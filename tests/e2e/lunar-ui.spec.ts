import { _electron as electron, expect, test } from "@playwright/test";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";

test("integrates the actual Lunar UI with presets, settings and live navigation", async () => {
  test.setTimeout(120_000);
  const profile = await mkdtemp(join(tmpdir(), "moon-lunar-integration-"));
  const server = createServer((_request, response) => response.end("<!doctype html><h1>Lunar navigation fixture</h1>"));
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as { port: number };
  const application = await electron.launch({ args: [".", `--user-data-dir=${profile}`], env: { ...process.env, NODE_ENV: "test", MOON_TEST_OFFLINE: "1", MOON_TEST_PROFILE_DIR: profile } });
  try {
    await expect.poll(() => application.windows().some(page => page.url().endsWith("/index.html")), { timeout: 20_000 }).toBe(true);
    const page = application.windows().find(page => page.url().endsWith("/index.html"))!;
    await page.getByLabel("Pular configuração inicial").click();
    const shell = page.locator(".moon-lunar-lab");
    await expect(shell).toHaveAttribute("data-lab-mode", "minimal");
    await expect(page.getByLabel("Personalizar meu Moon", { exact: true })).toBeVisible();
    await expect(page.locator(".moon-lab-composer")).toBeVisible();
    await expect(page.locator(".moon-lab-offline-badge")).toHaveCount(0);
    await page.getByLabel("Ferramentas do Moon", { exact: true }).click();
    await page.getByRole("button", { name: "Downloads", exact: true }).click();
    await expect(page.locator(".moon-drawer-title")).toHaveText("Downloads");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+k");
    await expect(page.getByLabel("Pesquisar com o Moon")).toBeFocused();
    await mkdir("deliverables", { recursive: true });
    await page.screenshot({ path: "deliverables/moon-lunar-integrated.png" });
    for (const preset of ["classic", "focus", "gamer", "minimal"]) {
      await page.getByLabel("Configurar barra lateral", { exact: true }).click();
      await page.getByLabel("Estilo da interface", { exact: true }).selectOption(preset);
      await page.getByLabel("Aplicar preset", { exact: true }).click();
      await expect(shell).toHaveAttribute("data-lab-mode", preset);
      await page.getByLabel("Fechar painel rápido").click();
    }
    await page.getByLabel("Personalizar meu Moon", { exact: true }).click();
    await page.getByLabel("Cores e papel de parede", { exact: true }).click();
    await expect(page.getByTestId("customization-center")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Modo e agenda", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(800, 800));
    await expect(page.getByLabel("Ferramentas do Moon", { exact: true })).toBeVisible();
    await page.getByLabel("Ferramentas do Moon", { exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Ferramentas do Moon" })).toBeVisible();
    await page.getByLabel("Fechar painel rápido").click();
    await page.screenshot({ path: "deliverables/moon-lunar-narrow.png" });
    await page.getByLabel("Pesquisar com o Moon").fill(`http://127.0.0.1:${address.port}/`);
    await page.getByLabel("Pesquisar na web", { exact: true }).click();
    await expect.poll(() => application.context().pages().some(p => p.url() === `http://127.0.0.1:${address.port}/`), { timeout: 15_000 }).toBe(true);
    await expect(page.locator(".moon-lab-composer")).toBeHidden();
  } finally {
    await application.close();
    await new Promise<void>(resolve => server.close(() => resolve()));
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
