import { expect, it, vi } from "vitest";
import { DefaultBrowserService, WINDOWS_DEFAULT_APPS, type DefaultBrowserHost } from "../../apps/desktop/electron/main/default-browser.js";

/**
 * B4: tornar o Moon o navegador padrão.
 *
 * O que estes testes protegem não é "o botão funciona", é não mentir e não
 * sujar a máquina do usuário:
 * - em execução de desenvolvimento, nada é escrito no sistema;
 * - o estado relatado vem de `isDefaultProtocolClient`, não da suposição de
 *   que chamar `setAsDefaultProtocolClient` resolveu.
 */

function host(over: Partial<DefaultBrowserHost> & { padraoPara?: string[] } = {}) {
  const padrao = new Set(over.padraoPara ?? []);
  const registrados: string[] = [];
  const base: DefaultBrowserHost = {
    packaged: true,
    portable: false,
    appImage: false,
    platform: "win32",
    isDefaultProtocolClient: protocol => padrao.has(protocol),
    setAsDefaultProtocolClient: protocol => { registrados.push(protocol); return true; },
    openExternal: vi.fn(async () => undefined),
    ...over
  };
  return { host: base, registrados, padrao };
}

it("never touches the system from a development run", () => {
  // Isto registraria o electron.exe da pasta node_modules como o navegador do
  // usuário. Nada de escrever no registro dele por causa de um `npm start`.
  const { host: h, registrados } = host({ packaged: false });
  const service = new DefaultBrowserService(h);

  const status = service.status();

  expect(status.supported).toBe(false);
  expect(status.isDefault).toBe(false);
  expect(status.reason).toContain("desenvolvimento");
  expect(registrados).toEqual([]);
});

it("does not write anything when only asked for the status", () => {
  const { host: h, registrados } = host({ padraoPara: ["https", "http"] });
  const service = new DefaultBrowserService(h);

  expect(service.status()).toMatchObject({ supported: true, isDefault: true });
  expect(registrados).toEqual([]);
});

it("is only default when it owns every web protocol", () => {
  // Ser padrão de http e não de https não serve para nada no uso diário.
  const { host: h } = host({ padraoPara: ["http"] });

  expect(new DefaultBrowserService(h).status().isDefault).toBe(false);
});

it("refuses a development run even when asked to change the default", async () => {
  const { host: h, registrados } = host({ packaged: false });

  const status = await new DefaultBrowserService(h).makeDefault();

  expect(status.supported).toBe(false);
  expect(registrados).toEqual([]);
});

it("registers every web protocol when asked", async () => {
  const { host: h, registrados, padrao } = host();
  h.setAsDefaultProtocolClient = protocol => { registrados.push(protocol); padrao.add(protocol); return true; };

  const status = await new DefaultBrowserService(h).makeDefault();

  expect(registrados).toEqual(["https", "http"]);
  expect(status).toMatchObject({ supported: true, isDefault: true });
});

it("does not claim success when the system still says otherwise", async () => {
  // No Windows 10 e 11 o UserChoice protege a escolha do usuário: registrar o
  // protocolo não torna o app padrão. Declarar vitória aqui seria mentira.
  const { host: h } = host(); // registra, mas o sistema nunca passa a apontar

  const status = await new DefaultBrowserService(h).makeDefault();

  expect(status.isDefault).toBe(false);
  expect(status.completion).toBe("windows-settings");
});

it("opens the Windows settings page so the user can finish", async () => {
  const abrir = vi.fn(async () => undefined);
  const { host: h } = host({ openExternal: abrir });

  await new DefaultBrowserService(h).makeDefault();

  expect(abrir).toHaveBeenCalledWith(WINDOWS_DEFAULT_APPS);
});

it("does not open Windows settings when it already became the default", async () => {
  const abrir = vi.fn(async () => undefined);
  const { host: h, registrados, padrao } = host({ openExternal: abrir });
  h.setAsDefaultProtocolClient = protocol => { registrados.push(protocol); padrao.add(protocol); return true; };

  await new DefaultBrowserService(h).makeDefault();

  expect(abrir).not.toHaveBeenCalled();
});

it("does not open Windows settings on Linux", async () => {
  // `ms-settings:` não existe fora do Windows; abrir isso seria um erro visível.
  const abrir = vi.fn(async () => undefined);
  const { host: h } = host({ platform: "linux", openExternal: abrir });

  const status = await new DefaultBrowserService(h).makeDefault();

  expect(abrir).not.toHaveBeenCalled();
  expect(status).toMatchObject({ supported: true, isDefault: false, completion: "manual" });
});

it("says plainly when the system is not supported", () => {
  const { host: h } = host({ platform: "aix" });

  expect(new DefaultBrowserService(h).status()).toMatchObject({ supported: false, reason: "Sistema não suportado: aix." });
});

// ---------------------------------------------------------------------------
// Formas em que o app roda de pasta temporária.
// ---------------------------------------------------------------------------

it("refuses a portable build, whose path disappears when Moon closes", async () => {
  // O `NativeUpdater` deste projeto já recusa portátil e AppImage pelo mesmo
  // motivo; o B4 ignorava os dois e deixaria um registro apontando para o nada.
  const { host: h, registrados } = host({ portable: true });

  expect(new DefaultBrowserService(h).status().supported).toBe(false);
  await new DefaultBrowserService(h).makeDefault();
  expect(registrados).toEqual([]);
});

it("refuses an AppImage for the same reason", async () => {
  const { host: h, registrados } = host({ appImage: true, platform: "linux" });

  const status = await new DefaultBrowserService(h).makeDefault();

  expect(status.supported).toBe(false);
  expect(status.reason).toContain("portátil");
  expect(registrados).toEqual([]);
});

// ---------------------------------------------------------------------------
// Como o usuário conclui, por plataforma.
// ---------------------------------------------------------------------------

it("tells Linux users to finish in their own system settings, promising no window", async () => {
  // Dizer "a janela do Windows abriu" no Linux seria mentira dupla.
  const abrir = vi.fn(async () => undefined);
  const { host: h } = host({ platform: "linux", openExternal: abrir });

  const status = await new DefaultBrowserService(h).makeDefault();

  expect(status.completion).toBe("manual");
  expect(abrir).not.toHaveBeenCalled();
});

it("expects the system's own dialog on macOS", async () => {
  const abrir = vi.fn(async () => undefined);
  const { host: h } = host({ platform: "darwin", openExternal: abrir });

  const status = await new DefaultBrowserService(h).makeDefault();

  expect(status.completion).toBe("system-dialog");
  expect(abrir).not.toHaveBeenCalled();
});

it("does not lose the registration when opening the Windows settings fails", async () => {
  // O registro já aconteceu. Deixar a exceção subir perderia esse fato e
  // mostraria "não foi possível falar com o sistema", que não é verdade.
  const { host: h, registrados } = host({ openExternal: async () => { throw new Error("shell indisponível"); } });

  const status = await new DefaultBrowserService(h).makeDefault();

  expect(registrados).toEqual(["https", "http"]);
  expect(status).toMatchObject({ supported: true, isDefault: false, completion: "manual" });
});

it("keeps reporting the system's answer when the registration call fails", async () => {
  // `setAsDefaultProtocolClient` devolvendo false não muda nada: o estado vem
  // de `isDefaultProtocolClient`, não do retorno da chamada.
  const { host: h } = host({ setAsDefaultProtocolClient: () => false });

  const status = await new DefaultBrowserService(h).makeDefault();

  expect(status.isDefault).toBe(false);
  expect(status.completion).toBe("windows-settings");
});
