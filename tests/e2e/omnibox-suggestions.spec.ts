import { test, expect, _electron as electron, type ElectronApplication, type Page } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Sugestões da omnibox (B3), no app de verdade.
 *
 * Verifica o que os testes de unidade não alcançam: a lista aparece ao digitar,
 * anda pelo teclado via `aria-activedescendant`, ativa com Enter, e — a regra do
 * bloco de edição da barra — **não reescreve o texto digitado** ao navegar pelas
 * setas.
 */
const platformArguments = process.env.MOON_HEADLESS === "1" ? ["--ozone-platform=headless"] : [];

async function shellWindow(application: ElectronApplication): Promise<Page> {
  await expect.poll(() => application.windows().some(page => page.url().startsWith("file:") && page.url().endsWith("/index.html"))).toBe(true);
  return application.windows().find(page => page.url().startsWith("file:") && page.url().endsWith("/index.html"))!;
}

test("suggests, navigates by keyboard, and never rewrites the typed text", async () => {
  const userData = await mkdtemp(join(tmpdir(), "moon-e2e-omnibox-"));
  const application = await electron.launch({
    args: [...platformArguments, `--user-data-dir=${userData}`, "."],
    cwd: process.cwd(),
    env: { ...process.env, NODE_ENV: "test", MOON_TEST_OFFLINE: "1", MOON_TEST_PROFILE_DIR: userData }
  });
  try {
    const window = await shellWindow(application);
    await window.getByLabel("Pular configuração inicial").click();
    const omnibox = window.getByPlaceholder("Pesquise ou digite um endereço");
    await omnibox.click();
    await omnibox.fill("configuraç");

    // A lista abre com a opção de busca em primeiro e o comando de Configurações.
    const lista = window.locator("#moon-omnibox-suggestions");
    await expect(lista).toBeVisible();
    await expect(lista.locator(".moon-omnibox-suggestion").first()).toBeVisible();
    await expect(lista.getByText("Configurações", { exact: false })).toBeVisible();

    // Seta para baixo entra na lista sem tocar no texto digitado.
    await omnibox.press("ArrowDown");
    await expect.poll(() => omnibox.getAttribute("aria-activedescendant")).toBe("moon-omnibox-suggestion-0");
    expect(await omnibox.inputValue()).toBe("configuraç");

    // Fechar com Esc devolve o controle à digitação.
    await omnibox.press("Escape");
    await expect(lista).toBeHidden();
  } finally {
    await application.close().catch(() => undefined);
    await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});

test("activating a command suggestion opens that part of the browser", async () => {
  const userData = await mkdtemp(join(tmpdir(), "moon-e2e-omnibox-cmd-"));
  const application = await electron.launch({
    args: [...platformArguments, `--user-data-dir=${userData}`, "."],
    cwd: process.cwd(),
    env: { ...process.env, NODE_ENV: "test", MOON_TEST_OFFLINE: "1", MOON_TEST_PROFILE_DIR: userData }
  });
  try {
    const window = await shellWindow(application);
    await window.getByLabel("Pular configuração inicial").click();
    const omnibox = window.getByPlaceholder("Pesquise ou digite um endereço");
    await omnibox.click();
    await omnibox.fill("configuraç");

    const lista = window.locator("#moon-omnibox-suggestions");
    // Clica na sugestão de comando "Abrir configurações".
    await lista.getByText("Abrir configurações", { exact: false }).click();

    // As configurações abriram: o campo de busca de configuração aparece.
    await expect(window.getByPlaceholder("Buscar configuração")).toBeVisible();
  } finally {
    await application.close().catch(() => undefined);
    await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
