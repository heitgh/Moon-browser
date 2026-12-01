import { test, expect, _electron as electron, type ElectronApplication, type Page } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, type Server } from "node:http";

/**
 * Atalhos padrão (B2), verificados no app de verdade.
 *
 * Dois deles não existiam e são os que mais aparecem no uso diário:
 * recarregar a página e reabrir a aba fechada. "Recarregar" tinha um detalhe
 * que só o app revela: o menu nativo usava `role: "reload"`, que recarrega o
 * `webContents` da janela — a shell do Moon — e não a `WebContentsView` do
 * site. Por isso o teste olha os **dois** lados: o servidor da página recebeu
 * um acesso novo, e o marcador posto na shell sobreviveu.
 */

const platformArguments = process.env.MOON_HEADLESS === "1" ? ["--ozone-platform=headless"] : [];

async function startFixture(): Promise<{ server: Server; url: string; hits: () => number }> {
  let hits = 0;
  const server = createServer((request, response) => {
    // Contar SO a pagina. O favicon chega tarde e sozinho faria o "um acesso
    // novo" passar sem recarga nenhuma: seria falso positivo por tempo.
    if (request.url === "/") hits += 1;
    response.setHeader("cache-control", "no-store");
    response.end("<!doctype html><title>Atalhos</title><h1>Pagina de teste</h1>");
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as { port: number };
  return { server, url: `http://127.0.0.1:${port}/`, hits: () => hits };
}

async function shellWindow(application: ElectronApplication): Promise<Page> {
  await expect.poll(() => application.windows().some(page => page.url().startsWith("file:") && page.url().endsWith("/index.html"))).toBe(true);
  return application.windows().find(page => page.url().startsWith("file:") && page.url().endsWith("/index.html"))!;
}

const tabUrls = (page: Page) => page.evaluate(() =>
  (window as unknown as { moonBrowser: { getTabs(): Promise<Array<{ url: string }>> } })
    .moonBrowser.getTabs().then(tabs => tabs.map(tab => tab.url)));

test("reloads the page itself, reopens a closed tab and switches tabs by number", async () => {
  const fixture = await startFixture();
  const userData = await mkdtemp(join(tmpdir(), "moon-e2e-shortcuts-"));
  const application = await electron.launch({
    args: [...platformArguments, `--user-data-dir=${userData}`, "."],
    cwd: process.cwd(),
    env: { ...process.env, NODE_ENV: "test", MOON_TEST_OFFLINE: "1", MOON_TEST_PROFILE_DIR: userData }
  });
  try {
    const window = await shellWindow(application);
    await window.getByLabel("Pular configuração inicial").click();
    await window.getByPlaceholder("Pesquise ou digite um endereço").fill(fixture.url);
    await window.getByLabel("Abrir endereço").click();
    await expect.poll(() => fixture.hits()).toBeGreaterThan(0);

    // --- Ctrl+R recarrega a PAGINA, e nao a interface
    await window.evaluate(() => { (window as unknown as { __moonShell: number }).__moonShell = 42; });
    const before = fixture.hits();
    await window.keyboard.press("Control+r");
    await expect.poll(() => fixture.hits(), { timeout: 15_000 }).toBeGreaterThan(before);
    expect(await window.evaluate(() => (window as unknown as { __moonShell?: number }).__moonShell)).toBe(42);

    // --- Ctrl+W fecha e Ctrl+Shift+T reabre a mesma URL
    await window.keyboard.press("Control+w");
    await expect.poll(async () => (await tabUrls(window)).some(url => url.startsWith("http://127.0.0.1"))).toBe(false);
    await window.keyboard.press("Control+Shift+T");
    await expect.poll(async () => (await tabUrls(window)).some(url => url === fixture.url), { timeout: 15_000 }).toBe(true);

    // --- Ctrl+1 volta para a primeira aba
    await expect.poll(async () => (await tabUrls(window)).length).toBe(2);
    await window.keyboard.press("Control+1");
    await expect.poll(() => window.evaluate(() =>
      (window as unknown as { moonBrowser: { getTabs(): Promise<Array<{ url: string; active?: boolean }>> } })
        .moonBrowser.getTabs().then(tabs => tabs.findIndex(tab => tab.active)))).toBe(0);
  } finally {
    await application.close().catch(() => undefined);
    fixture.server.close();
    await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});

test("does not trigger a Ctrl shortcut when AltGr is pressed", async () => {
  // AltGr chega como Ctrl+Alt no Windows. Num teclado ABNT2 isso e digitacao
  // normal, e abrir uma aba no meio dela seria um defeito de uso diario.
  const userData = await mkdtemp(join(tmpdir(), "moon-e2e-altgr-"));
  const application = await electron.launch({
    args: [...platformArguments, `--user-data-dir=${userData}`, "."],
    cwd: process.cwd(),
    env: { ...process.env, NODE_ENV: "test", MOON_TEST_OFFLINE: "1", MOON_TEST_PROFILE_DIR: userData }
  });
  try {
    const window = await shellWindow(application);
    await window.getByLabel("Pular configuração inicial").click();
    await expect(window.locator(".moon-tab")).toHaveCount(1);

    await window.keyboard.press("Control+Alt+t");
    await window.waitForTimeout(500);

    await expect(window.locator(".moon-tab")).toHaveCount(1);
  } finally {
    await application.close().catch(() => undefined);
    await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
