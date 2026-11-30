import { expect, it, vi } from "vitest";
import { parseExternalUrl, externalUrlsFrom, openExternalLinks, type ExternalLinkHost } from "../../apps/desktop/electron/main/external-links.js";

/**
 * Link recebido de fora do Moon (B4).
 *
 * O argumento vem da linha de comando, controlada por outro programa, então
 * estes testes são de segurança antes de serem de recurso: esquema permitido,
 * portão bloqueado não navega, e janela anônima ou de convidado nunca recebe.
 */

function host(over: Partial<ExternalLinkHost> = {}) {
  const abertos: Array<{ windowId: string; url: string }> = [];
  const focadas: string[] = [];
  const base: ExternalLinkHost = {
    focusGate: () => false,
    targetWindow: () => "janela-normal",
    openInTab: async (windowId, url) => { abertos.push({ windowId, url }); },
    focus: windowId => { focadas.push(windowId); },
    ...over
  };
  return { host: base, abertos, focadas };
}

// ---------------------------------------------------------------------------
// Esquemas aceitos
// ---------------------------------------------------------------------------

it("accepts only web addresses", () => {
  expect(parseExternalUrl("https://example.com/a")).toBe("https://example.com/a");
  expect(parseExternalUrl("http://example.com/")).toBe("http://example.com/");
});

it("refuses schemes that would read the disk or reach privileged pages", () => {
  // O argumento vem de outro programa. Lista de permissão, não de bloqueio.
  for (const perigoso of [
    "file:///C:/Users/alguem/Documents/segredo.txt",
    "moon://settings/system",
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "ms-settings:defaultapps",
    "chrome://version",
    "\\\\servidor\\compartilhado",
    "--user-data-dir=/tmp/x",
    "",
    "nao é url"
  ]) expect(parseExternalUrl(perigoso), perigoso).toBeUndefined();
});

it("refuses anything that is not a string, and absurd lengths", () => {
  expect(parseExternalUrl(undefined)).toBeUndefined();
  expect(parseExternalUrl(42)).toBeUndefined();
  expect(parseExternalUrl(`https://example.com/${"a".repeat(3000)}`)).toBeUndefined();
});

it("picks the web addresses out of a command line and ignores the rest", () => {
  const argv = [
    "C:\\Program Files\\Moon\\Moon.exe",
    "--user-data-dir=C:\\perfil",
    "https://example.com/um",
    "file:///C:/secreto.txt",
    "https://example.com/dois",
    "https://example.com/um"
  ];

  expect(externalUrlsFrom(argv)).toEqual(["https://example.com/um", "https://example.com/dois"]);
});

// ---------------------------------------------------------------------------
// O portão de perfil bloqueado continua vencendo
// ---------------------------------------------------------------------------

it("never navigates while a locked profile gate is open", async () => {
  // Era a razão de o código antigo descartar a URL, e continua valendo: um
  // link externo não pode servir para espiar um perfil trancado.
  const { host: h, abertos } = host({ focusGate: () => true });

  const abriu = await openExternalLinks(h, ["https://example.com/"]);

  expect(abriu).toBe(0);
  expect(abertos).toEqual([]);
});

it("does not navigate when there is no window fit to receive the link", async () => {
  // `targetWindow` só devolve janela normal e desbloqueada: sem ela, nada abre,
  // em vez de o link cair numa janela anônima ou de convidado.
  const { host: h, abertos } = host({ targetWindow: () => undefined });

  const abriu = await openExternalLinks(h, ["https://example.com/"]);

  expect(abriu).toBe(0);
  expect(abertos).toEqual([]);
});

// ---------------------------------------------------------------------------
// O caminho que faltava: o link abre
// ---------------------------------------------------------------------------

it("opens the received link in a tab and brings the window forward", async () => {
  const { host: h, abertos, focadas } = host();

  const abriu = await openExternalLinks(h, ["https://example.com/pagina"]);

  expect(abriu).toBe(1);
  expect(abertos).toEqual([{ windowId: "janela-normal", url: "https://example.com/pagina" }]);
  expect(focadas).toEqual(["janela-normal"]);
});

it("opens every received link, not just the first", async () => {
  const { host: h, abertos } = host();

  await openExternalLinks(h, ["https://example.com/a", "https://example.com/b"]);

  expect(abertos.map(item => item.url)).toEqual(["https://example.com/a", "https://example.com/b"]);
});

it("just focuses the window when a second launch brings no link", async () => {
  // Abrir o Moon de novo sem link é só trazer a janela para a frente.
  const { host: h, abertos, focadas } = host();

  const abriu = await openExternalLinks(h, []);

  expect(abriu).toBe(0);
  expect(abertos).toEqual([]);
  expect(focadas).toEqual(["janela-normal"]);
});

it("does not even focus when a gate is open and no link came", async () => {
  const focus = vi.fn();
  const { host: h } = host({ focusGate: () => true, focus });

  await openExternalLinks(h, []);

  expect(focus).not.toHaveBeenCalled();
});
