import { test, expect, _electron as electron } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Navegador padrão (B4), no app de verdade.
 *
 * O E2E roda o Moon **não empacotado**, que é exatamente o caso em que mexer
 * no sistema seria errado: `setAsDefaultProtocolClient` registraria o
 * `electron.exe` da pasta `node_modules` como o navegador do usuário. Então
 * este teste verifica a salvaguarda de ponta a ponta: a tela precisa dizer que
 * não está disponível, e o botão precisa estar desabilitado.
 */

const platformArguments = process.env.MOON_HEADLESS === "1" ? ["--ozone-platform=headless"] : [];

test("refuses to touch the system default from an unpackaged run, and says so", async () => {
  const userData = await mkdtemp(join(tmpdir(), "moon-e2e-default-browser-"));
  const application = await electron.launch({
    args: [...platformArguments, `--user-data-dir=${userData}`, "."],
    cwd: process.cwd(),
    env: { ...process.env, NODE_ENV: "test", MOON_TEST_OFFLINE: "1", MOON_TEST_PROFILE_DIR: userData }
  });
  try {
    await expect.poll(() => application.windows().some(page => page.url().endsWith("/index.html"))).toBe(true);
    const window = application.windows().find(page => page.url().endsWith("/index.html"))!;
    await window.getByLabel("Pular configuração inicial").click();

    // O estado vem do processo principal, não de um texto fixo na interface.
    const status = await window.evaluate(() => (window as unknown as {
      moonBrowser: { getDefaultBrowserStatus(): Promise<{ supported: boolean; isDefault: boolean; reason?: string }> }
    }).moonBrowser.getDefaultBrowserStatus());
    expect(status.supported).toBe(false);
    expect(status.isDefault).toBe(false);
    expect(status.reason).toContain("desenvolvimento");

    // E a tela mostra isso, com o botão fora de alcance.
    await window.getByLabel("Configurações", { exact: true }).click();
    // As seções do painel são botões com texto, não aria-label.
    await window.getByRole("button", { name: "Sistema", exact: false }).first().click();
    await expect(window.getByText("Disponível apenas no Moon instalado", { exact: false })).toBeVisible();
    await expect(window.getByRole("button", { name: "Tornar o Moon o navegador padrão" })).toBeDisabled();
  } finally {
    await application.close().catch(() => undefined);
    await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});

test("finds the default browser setting by searching for it in Portuguese", async () => {
  const userData = await mkdtemp(join(tmpdir(), "moon-e2e-default-search-"));
  const application = await electron.launch({
    args: [...platformArguments, `--user-data-dir=${userData}`, "."],
    cwd: process.cwd(),
    env: { ...process.env, NODE_ENV: "test", MOON_TEST_OFFLINE: "1", MOON_TEST_PROFILE_DIR: userData }
  });
  try {
    await expect.poll(() => application.windows().some(page => page.url().endsWith("/index.html"))).toBe(true);
    const window = application.windows().find(page => page.url().endsWith("/index.html"))!;
    await window.getByLabel("Pular configuração inicial").click();
    await window.getByLabel("Configurações", { exact: true }).click();

    await window.getByPlaceholder("Buscar configuração").fill("abrir links");

    // Nao basta o texto aparecer em algum lugar da tela: o resultado tem de
    // existir e levar a secao certa. Sem o clique, este teste passaria mesmo
    // se a busca nao devolvesse nada.
    const resultado = window.getByRole("button", { name: "Abrir Navegador padrão" });
    await expect(resultado).toBeVisible();
    await resultado.click();
    await expect(window.getByText("Define se links abertos em outros programas vêm para o Moon", { exact: false })).toBeVisible();
  } finally {
    await application.close().catch(() => undefined);
    await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
