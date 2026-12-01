import { expect, it, vi, beforeEach } from "vitest";
import type { Session } from "electron";

/**
 * A4: o Moon não pode buscar listas de filtro na rede sem que o usuário queira.
 *
 * `initialize()` chamava `ElectronBlocker.fromPrebuiltAdsAndTracking(url => fetch(...))`
 * na subida do app, sem olhar `trackerProtection`. Resultado: o Moon contatava
 * `raw.githubusercontent.com` (terceiro) ao abrir, mesmo com a proteção contra
 * rastreadores desligada, e antes de o usuário navegar em nada.
 *
 * Ler o cache em disco, porém, **não** é tráfego a terceiro: isso continua
 * acontecendo na subida, para o motor já estar pronto e nada escapar do filtro.
 */

const fixture = vi.hoisted(() => ({
  buscas: [] as string[],
  construcoes: 0,
  /** Há cache em disco? Controla o `read` como o arquivo real controlaria. */
  cache: false,
  /** A rede responde? Sinalizador, para um teste não vazar estado no seguinte. */
  rede: true,
  escritas: 0
}));

vi.mock("electron", () => ({
  app: { getPath: () => "/perfil-de-teste" }
}));
vi.mock("cross-fetch", () => ({
  default: (url: string) => {
    fixture.buscas.push(url);
    return fixture.rede ? Promise.resolve(new Response("")) : Promise.reject(new Error("sem rede"));
  }
}));
vi.mock("node:fs/promises", () => ({
  readFile: () => fixture.cache ? Promise.resolve(Buffer.from("motor-serializado")) : Promise.reject(new Error("sem cache")),
  writeFile: () => { fixture.escritas += 1; return Promise.resolve(); }
}));
vi.mock("@ghostery/adblocker-electron", () => ({
  ElectronBlocker: {
    /**
     * Fiel ao contrato real no que importa aqui: a dependência primeiro tenta o
     * cache (`read`) e **só busca na rede se o cache não servir**. O `fetch`
     * recebido é quem decide se a rede é permitida — é assim que o serviço
     * implementa "carrega do disco sem tocar a rede".
     */
    fromPrebuiltAdsAndTracking: async (
      buscar: (url: string) => Promise<unknown>,
      opcoes: { read: (p: string) => Promise<Buffer>; write: (p: string, d: Buffer) => Promise<void>; path: string }
    ) => {
      fixture.construcoes += 1;
      const motor = {
        onBeforeRequest: (_d: unknown, cb: (r: { cancel: boolean }) => void) => cb({ cancel: true }),
        onHeadersReceived: (_d: unknown, cb: (r: unknown) => void) => cb({ cancel: false })
      };
      try {
        await opcoes.read(opcoes.path);
        return motor; // cache serviu: nenhuma rede
      } catch {
        await buscar("https://raw.githubusercontent.com/ghostery/adblocker/master/packages/adblocker/assets/easylist/easylist.txt");
        await opcoes.write(opcoes.path, Buffer.from("motor-serializado"));
        return motor;
      }
    }
  }
}));

const { ElectronAdblockService } = await import("../../apps/desktop/electron/services/adblock-service.js");

type Pipeline = {
  beforeRequest?: (d: unknown, s: Session) => unknown;
  headersReceived?: (d: unknown, s: Session) => unknown;
};

/** `semDono` simula janela privada: sessão sem perfil persistente. */
function montar(trackerProtection: boolean, semDono = false) {
  const persistentOwner = semDono ? undefined : "perfil-1";
  const registrado: Pipeline = {};
  const pipeline = { register: (etapa: Pipeline) => {
    registrado.beforeRequest = etapa.beforeRequest;
    registrado.headersReceived = etapa.headersReceived;
  } };
  const privacy = {
    settings: () => ({ trackerProtection }),
    blocksTrackers: () => trackerProtection,
    persistentOwner: () => persistentOwner
  };
  const windows = { list: () => [], idForWebContents: () => undefined, profileId: () => "perfil-1" };
  const service = new ElectronAdblockService(windows as never, pipeline as never, privacy as never);
  return { service, registrado };
}

/** Uma requisição que a proteção consideraria bloqueável. */
const pedido = { url: "https://rastreador.example/pixel.gif", resourceType: "image", webContentsId: 1 };
const assentar = () => new Promise(resolve => setTimeout(resolve, 20));

beforeEach(() => {
  fixture.buscas = []; fixture.construcoes = 0; fixture.cache = false; fixture.rede = true; fixture.escritas = 0;
});

// ---------------------------------------------------------------------------
// 1. Sem tráfego a terceiro que o usuário não pediu.
// ---------------------------------------------------------------------------

it("does not reach the network on startup when tracker protection is off", async () => {
  const { service } = montar(false);

  await service.initialize();

  expect(fixture.buscas).toEqual([]);
});

it("does not reach the network on startup even when protection is on", async () => {
  // Ligada ou não, abrir o navegador não é consentimento para tráfego a
  // terceiro: as listas só são buscadas quando a proteção for de fato usada.
  const { service } = montar(true);

  await service.initialize();

  expect(fixture.buscas).toEqual([]);
});

it("never fetches the lists while protection stays off, even while browsing", async () => {
  const { service, registrado } = montar(false);
  await service.initialize();

  registrado.beforeRequest!(pedido, {} as Session);
  registrado.headersReceived!(pedido, {} as Session);

  await assentar();
  expect(fixture.buscas).toEqual([]);
});

it("never reaches the network when the app never allowed it", async () => {
  // `main.ts` só chama `initialize()` fora do teste offline (MOON_TEST_OFFLINE).
  // Sem essa liberação, nem navegar com a proteção ligada busca lista nenhuma.
  const { registrado } = montar(true);

  registrado.beforeRequest!(pedido, {} as Session);
  registrado.beforeRequest!(pedido, {} as Session);

  await assentar();
  expect(fixture.buscas).toEqual([]);
  expect(fixture.construcoes).toBe(0);
});

// ---------------------------------------------------------------------------
// 2. Cache em disco não é tráfego: carrega na subida, sem rede.
// ---------------------------------------------------------------------------

it("loads from the on-disk cache at startup without touching the network", async () => {
  // Esta é a diferença que mantém a proteção forte: com o `.bin` já gravado,
  // o motor fica pronto antes da primeira navegação e nada escapa do filtro.
  fixture.cache = true;
  const { service } = montar(true);

  await service.initialize();

  expect(fixture.buscas).toEqual([]);
  expect(service.status("perfil-1")).toMatchObject({ phase: "active", enabled: true });
});

it("filters the very first request when the cache was already there", async () => {
  fixture.cache = true;
  const { service, registrado } = montar(true);
  await service.initialize();

  expect(registrado.beforeRequest!(pedido, {} as Session)).toBeInstanceOf(Promise);
  expect(fixture.buscas).toEqual([]);
});

it("does not read the cache at startup when protection is off", async () => {
  // Nem disco: sem proteção, não há motor a preparar.
  fixture.cache = true;
  const { service } = montar(false);

  await service.initialize();

  expect(service.status("perfil-1")).toMatchObject({ phase: "disabled" });
});

// ---------------------------------------------------------------------------
// 3. Sem cache: busca só quando a proteção é usada de fato.
// ---------------------------------------------------------------------------

it("fetches the lists when protection is on and a blockable request appears", async () => {
  const { service, registrado } = montar(true);
  await service.initialize();

  registrado.beforeRequest!(pedido, {} as Session);
  await vi.waitFor(() => expect(fixture.buscas.length).toBe(1));

  expect(fixture.buscas[0]).toContain("raw.githubusercontent.com");
});

it("downloads once, not per request", async () => {
  const { service, registrado } = montar(true);
  await service.initialize();

  registrado.beforeRequest!(pedido, {} as Session);
  registrado.beforeRequest!(pedido, {} as Session);
  registrado.beforeRequest!(pedido, {} as Session);
  await vi.waitFor(() => expect(fixture.buscas.length).toBe(1));
  await assentar();

  expect(fixture.buscas.length).toBe(1);
});

it("does not download again after the engine is ready", async () => {
  const { service, registrado } = montar(true);
  await service.initialize();
  registrado.beforeRequest!(pedido, {} as Session);
  await vi.waitFor(() => expect(fixture.buscas.length).toBe(1));

  registrado.beforeRequest!(pedido, {} as Session);
  registrado.headersReceived!(pedido, {} as Session);
  await assentar();

  expect(fixture.buscas.length).toBe(1);
});

it("lets the request through while the engine is still loading", async () => {
  // Falha aberta: a primeira requisição não fica pendurada esperando download.
  const { service, registrado } = montar(true);
  await service.initialize();

  expect(registrado.beforeRequest!(pedido, {} as Session)).toBeUndefined();
});

// ---------------------------------------------------------------------------
// 4. Falha de rede não pode matar o AdBlock até reiniciar.
// ---------------------------------------------------------------------------

it("reports failure when the download fails", async () => {
  fixture.rede = false;
  const { service, registrado } = montar(true);
  await service.initialize();

  registrado.beforeRequest!(pedido, {} as Session);
  await vi.waitFor(() => expect(service.status("perfil-1").phase).toBe("failed"));

  expect(service.status("perfil-1").error).toBeTruthy();
});

it("tries again on a later request after a failed download", async () => {
  // Sem isto, abrir o app offline e visitar uma página local queimaria a única
  // tentativa, e o AdBlock ficaria morto mesmo com a rede de volta.
  fixture.rede = false;
  const { service, registrado } = montar(true);
  await service.initialize();

  registrado.beforeRequest!(pedido, {} as Session);
  await vi.waitFor(() => expect(service.status("perfil-1").phase).toBe("failed"));

  fixture.rede = true;
  registrado.beforeRequest!(pedido, {} as Session);
  await vi.waitFor(() => expect(service.status("perfil-1").phase).toBe("active"));

  expect(service.status("perfil-1").error).toBeUndefined();
});

// ---------------------------------------------------------------------------
// 5. O que a UI mostra, e o botão que o usuário precisa alcançar.
// ---------------------------------------------------------------------------

it("reports idle, not loading, while protection is on and nothing is loading", async () => {
  // "loading" eterno seria mentira, e a UI desabilita o botão do AdBlock
  // enquanto a fase for "loading": o usuário não conseguiria desligar a
  // proteção sem antes navegar. Por isso existe o estado `idle`.
  const { service } = montar(true);

  await service.initialize();

  expect(service.status("perfil-1")).toMatchObject({ phase: "idle", enabled: true });
});

it("reports loading only while a download is in flight", async () => {
  const { service, registrado } = montar(true);
  await service.initialize();

  registrado.beforeRequest!(pedido, {} as Session);

  expect(service.status("perfil-1").phase).toBe("loading");
  await vi.waitFor(() => expect(service.status("perfil-1").phase).toBe("active"));
});

it("reports disabled while protection is off", async () => {
  const { service } = montar(false);
  await service.initialize();

  expect(service.status("perfil-1")).toMatchObject({ phase: "disabled", enabled: false });
});

// ---------------------------------------------------------------------------
// 6. Contagem de bloqueios.
// ---------------------------------------------------------------------------

it("counts a blocked request against the owning profile", async () => {
  fixture.cache = true;
  const { service, registrado } = montar(true);
  await service.initialize();

  await registrado.beforeRequest!(pedido, {} as Session);

  expect(service.status("perfil-1").blockedCount).toBe(1);
});

it("does not count blocks for a session without a persistent owner", async () => {
  // Janela privada: filtra, mas não deixa rastro de contagem no perfil.
  fixture.cache = true;
  const { service, registrado } = montar(true, true);
  await service.initialize();

  await registrado.beforeRequest!(pedido, {} as Session);

  expect(service.status("perfil-1").blockedCount).toBe(0);
});
