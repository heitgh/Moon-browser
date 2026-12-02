import { _electron as electron, expect, test } from "@playwright/test";
import type { ElectronApplication, Page } from "@playwright/test";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

const runtimeDirectory = process.env.XDG_RUNTIME_DIR ?? `/run/user/${process.getuid?.() ?? 1000}`;
const detectedWayland = process.env.MOON_HEADLESS === "1" ? undefined : process.env.WAYLAND_DISPLAY ?? (existsSync(join(runtimeDirectory, "wayland-1")) ? "wayland-1" : undefined);
const detectedDisplay = process.env.DISPLAY ?? (existsSync("/tmp/.X11-unix/X0") ? ":0" : undefined);
const desktopEnv = { ...process.env, MOON_TEST_OFFLINE: "1", ...(detectedWayland ? { WAYLAND_DISPLAY: detectedWayland, XDG_RUNTIME_DIR: runtimeDirectory } : {}), ...(detectedDisplay ? { DISPLAY: detectedDisplay } : {}) };
const platformArguments = process.env.MOON_HEADLESS === "1" ? ["--ozone-platform=headless"] : detectedWayland
  ? ["--ozone-platform=wayland"]
  : [];

// Exercise the native quit path and retain stderr/signal on failures.
async function quitDesktop(application: ElectronApplication): Promise<void> {
  const child = application.process();
  if (child.exitCode !== null) return;
  let stderr = "";
  child.stderr?.on("data", chunk => { stderr += String(chunk); });
  const exitCode = new Promise<number | null>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Native Electron quit exceeded 12 seconds")), 12_000);
    child.once("exit", code => { clearTimeout(timeout); resolve(code); });
  });
  // Electron may terminate before the DevTools evaluation can acknowledge quit.
  void application.evaluate(({ app }) => { setImmediate(() => app.quit()); }).catch(() => undefined);
  expect(await exitCode, `Signal: ${child.signalCode}; stderr: ${stderr}`).toBe(0);
}

async function shellWindow(application: ElectronApplication): Promise<Page> {
  await expect.poll(() => application.windows().some(page => page.url().startsWith("file:") && page.url().endsWith("/index.html")), { timeout: 15_000 }).toBe(true);
  return application.windows().find(page => page.url().startsWith("file:") && page.url().endsWith("/index.html"))!;
}

async function dismissOnboarding(page: Page): Promise<void> {
  const skip = page.getByLabel("Pular configuração inicial");
  await skip.waitFor({ state: "visible", timeout: 15_000 });
  await skip.click();
}

async function selectValue(page: Page, label: string, value: string): Promise<void> {
  await page.locator("label.moon-field", { hasText: label }).locator("select").first().evaluate((node, next) => {
    const select = node as HTMLSelectElement; select.value = next; select.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
}

async function setViewport(application: ElectronApplication, page: Page, width: number, height: number): Promise<void> {
  await application.evaluate(({ BrowserWindow }, size) => {
    const browserWindow = BrowserWindow.getAllWindows()[0];
    if (!browserWindow) throw new Error("Moon window is unavailable");
    browserWindow.setContentSize(size.width, size.height, false);
    return true;
  }, { width, height });
  await page.setViewportSize({ width, height });
}

async function startBrowserLifecycleFixture(): Promise<{ readonly origin: string; close(): Promise<void> }> {
  const server = createServer((request, response) => {
    response.setHeader("content-type", "text/html; charset=utf-8");
    if (request.url === "/oauth") {
      response.end('<!doctype html><button id="complete" onclick="window.opener.postMessage(\'oauth-complete\', \'*\');window.close()">Concluir</button>');
      return;
    }
    response.end(`<!doctype html>
      <button id="popup" onclick="window.popupRef=window.open('/oauth','moon-oauth','popup,width=480,height=640')">Login</button>
      <button id="fullscreen" onclick="document.documentElement.requestFullscreen()">Fullscreen</button>
      <script>window.addEventListener('message', event => { window.oauthResult = event.data; });</script>`);
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address() as AddressInfo;
  return {
    origin: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
  };
}

test("preserves OAuth popup semantics and restores the shell after HTML fullscreen", async () => {
  const fixture = await startBrowserLifecycleFixture();
  const userData = await mkdtemp(join(tmpdir(), "moon-e2e-browser-lifecycle-"));
  const application = await electron.launch({
    args: [...platformArguments, `--user-data-dir=${userData}`, "."],
    cwd: process.cwd(),
    env: { ...desktopEnv, NODE_ENV: "test", MOON_TEST_PROFILE_DIR: userData }
  });
  try {
    const shell = await shellWindow(application);
    await dismissOnboarding(shell);
    const omnibox = shell.getByPlaceholder("Pesquise ou digite um endereço");
    await omnibox.fill(fixture.origin);
    await shell.getByLabel("Abrir endereço").click();
    await expect.poll(() => shell.evaluate(origin => (window as unknown as { moonBrowser: { getTabs(): Promise<Array<{ url: string }>> } }).moonBrowser.getTabs().then(tabs => tabs.some(tab => tab.url === `${origin}/`)), fixture.origin)).toBe(true);

    // Tab metadata is updated before the renderer finishes navigating. Wait for
    // the actual document before opening the popup, including on slower Windows CI.
    await expect.poll(() => application.evaluate(async ({ webContents }, origin) => {
      const contents = webContents.getAllWebContents().find(candidate => candidate.getURL() === `${origin}/`);
      return contents ? await contents.executeJavaScript("Boolean(document.querySelector('#popup'))") : false;
    }, fixture.origin)).toBe(true);
    expect(await application.evaluate(async ({ webContents }, origin) => {
      const contents = webContents.getAllWebContents().find(candidate => candidate.getURL() === `${origin}/`);
      if (!contents) return false;
      return await contents.executeJavaScript("document.querySelector('#popup').click(); Boolean(window.popupRef)", true);
    }, fixture.origin)).toBe(true);
    // Inspect the native popup rather than depending on Playwright's window event.
    await expect.poll(() => application.evaluate(({ BrowserWindow }, origin) =>
      BrowserWindow.getAllWindows().some(window => !window.isDestroyed() && !window.webContents.isDestroyed() && window.webContents.getURL() === `${origin}/oauth`), fixture.origin)).toBe(true);
    await expect.poll(() => application.evaluate(async ({ BrowserWindow }, origin) => {
      const popup = BrowserWindow.getAllWindows().find(window => window.webContents.getURL() === `${origin}/oauth`);
      return popup ? await popup.webContents.executeJavaScript("Boolean(window.opener && document.querySelector('#complete'))") : false;
    }, fixture.origin)).toBe(true);
    await application.evaluate(async ({ BrowserWindow }, origin) => {
      const popup = BrowserWindow.getAllWindows().find(window => window.webContents.getURL() === `${origin}/oauth`);
      if (!popup) throw new Error("OAuth popup is unavailable");
      await popup.webContents.executeJavaScript("document.querySelector('#complete').click()", true);
    }, fixture.origin);
    await expect.poll(() => application.evaluate(({ BrowserWindow }, origin) =>
      BrowserWindow.getAllWindows().some(window => !window.isDestroyed() && !window.webContents.isDestroyed() && window.webContents.getURL() === `${origin}/oauth`), fixture.origin)).toBe(false);
    await expect.poll(() => application.evaluate(async ({ webContents }, origin) => {
      const contents = webContents.getAllWebContents().find(candidate => candidate.getURL() === `${origin}/`);
      return contents ? await contents.executeJavaScript("window.oauthResult") : undefined;
    }, fixture.origin)).toBe("oauth-complete");

    const fullscreenResult = await application.evaluate(({ webContents }, origin) => {
      const contents = webContents.getAllWebContents().find(candidate => candidate.getURL() === `${origin}/`);
      if (!contents) return false;
      contents.emit("enter-html-full-screen");
      return true;
    }, fixture.origin);
    expect(fullscreenResult).toBe(true);
    await expect.poll(() => shell.evaluate(() => document.documentElement.dataset.moonHtmlFullscreen)).toBe("true");
    await application.evaluate(({ webContents }, origin) => {
      const contents = webContents.getAllWebContents().find(candidate => candidate.getURL() === `${origin}/`);
      if (!contents) return false;
      contents.emit("leave-html-full-screen");
      return true;
    }, fixture.origin);
    await expect.poll(() => shell.evaluate(() => document.documentElement.dataset.moonHtmlFullscreen)).toBe("false");
    await expect(shell.getByLabel("Página inicial", { exact: true })).toBeVisible();
  } finally {
    await quitDesktop(application);
    await fixture.close();
    await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});

test("starts the packaged desktop shell and opens every primary panel", async () => {
  const userData = await mkdtemp(join(tmpdir(), "moon-e2e-smoke-"));
  const application = await electron.launch({
    args: [...platformArguments, `--user-data-dir=${userData}`, "."],
    cwd: process.cwd(),
    env: { ...desktopEnv, NODE_ENV: "test", MOON_TEST_PROFILE_DIR: userData }
  });

  try {
    const window = await shellWindow(application);
    await expect(window.getByRole("heading", { name: "Faça o Moon parecer seu" })).toBeVisible();
    await window.getByLabel("Pular configuração inicial").click();
    await expect(window.getByLabel("Página inicial", { exact: true })).toBeVisible();
    await expect(window.getByPlaceholder("Pesquise ou digite um endereço")).toBeVisible();

    const modules = [
      ["Workspaces", "Workspaces"],
      ["Favoritos", "Favoritos"],
      ["Downloads", "Downloads"],
      ["Histórico", "Histórico"],
      ["Traduzir página", "Tradutor"],
      ["Bloco de notas", "Bloco de notas"]
    ] as const;

    for (const [label, heading] of modules) {
      if (!(await window.getByRole("button", { name: label, exact: true }).isVisible())) {
        await window.getByLabel("Ferramentas do Moon", { exact: true }).click();
      }
      await window.getByRole("button", { name: label, exact: true }).click();
      await expect(window.locator(".moon-drawer-title")).toHaveText(heading);
    }

    await window.getByLabel("Configurações", { exact: true }).click();
    await expect(window.getByRole("dialog")).toBeVisible();
    await window.getByLabel("Simples", { exact: true }).click();
    await expect(window.getByRole("heading", { name: "Personalize o essencial" })).toBeVisible();
    await expect(window.locator(".moon-settings-mode")).toHaveText(["Simples", "Avançado", "Ver tudo"]);
    const search = window.getByLabel("Buscar nas configurações"); await search.fill("grossura da sidebar");
    await window.locator(".moon-settings-result").click(); await expect(window.getByRole("heading", { name: "Layout e densidade" })).toBeVisible();
    await window.getByLabel("Abrir configurações em página completa").evaluate(button => (button as HTMLButtonElement).click());
    await expect(window.getByTestId("customization-center")).toHaveAttribute("data-presentation", "page");
    await expect.poll(() => window.evaluate(() => (window as unknown as { moonBrowser: { getTabs(): Promise<Array<{ url: string }>> } }).moonBrowser.getTabs().then(tabs => tabs.some(tab => tab.url.startsWith("moon://settings/"))))).toBe(true);
    await window.getByLabel("Voltar à página inicial").click();
    await window.keyboard.press("Control+,"); await expect(window.getByRole("dialog")).toBeVisible(); await window.keyboard.press("Escape");
    await window.keyboard.press("Control+Shift+W"); await expect(window.locator(".moon-drawer-title")).toHaveText("Workspaces");
  } finally {
    await quitDesktop(application);
    await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});

test("restores the real tab session after an application restart", async () => {
  const userData = await mkdtemp(join(tmpdir(), "moon-e2e-profile-"));
  const launch = () => electron.launch({
    args: [...platformArguments, `--user-data-dir=${userData}`, "."],
    cwd: process.cwd(),
    env: { ...desktopEnv, NODE_ENV: "test", MOON_TEST_PROFILE_DIR: userData }
  });

  try {
    let application = await launch();
    try {
      const window = await shellWindow(application);
      await dismissOnboarding(window);
      await expect(window.locator(".moon-tab")).toHaveCount(1);
      await window.getByLabel("Nova aba (Ctrl+T)").click();
      await expect(window.locator(".moon-tab")).toHaveCount(2);
      await window.locator(".moon-tab").nth(1).click();
      const omnibox = window.getByPlaceholder("Pesquise ou digite um endereço");
      await omnibox.fill("https://example.com/");
      await window.getByLabel("Abrir endereço").click();
      await expect.poll(() => window.evaluate(() => (window as unknown as { moonBrowser: { getTabs(): Promise<Array<{ url: string }>> } }).moonBrowser.getTabs().then(tabs => tabs.map(tab => tab.url)))).toContain("https://example.com/");
    } finally {
      await quitDesktop(application);
    }

    application = await launch();
    try {
      const restored = await shellWindow(application);
      await expect(restored.locator(".moon-tab")).toHaveCount(2);
      const restoredUrls = await restored.evaluate(() => (window as unknown as { moonBrowser: { getTabs(): Promise<Array<{ url: string }>> } }).moonBrowser.getTabs().then(tabs => tabs.map(tab => tab.url)));
      expect(restoredUrls).toContain("https://example.com/");
    } finally {
      await quitDesktop(application);
    }
  } finally {
    await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});

test("persists theme, sidebar and Home customization after restart", async () => {
  const userData = await mkdtemp(join(tmpdir(), "moon-e2e-customization-"));
  const launch = () => electron.launch({ args: [...platformArguments, `--user-data-dir=${userData}`, "."], cwd: process.cwd(), env: { ...desktopEnv, NODE_ENV: "test", MOON_TEST_PROFILE_DIR: userData } });
  try {
    let application = await launch();
    try {
      const window = await shellWindow(application);
      await dismissOnboarding(window);
      await window.getByLabel("Configurações", { exact: true }).click();
      await window.getByLabel("Aparência", { exact: true }).click();
      await selectValue(window, "Modo", "light");
      await window.getByLabel("Layout e densidade", { exact: true }).click();
      await selectValue(window, "Posição da sidebar", "right");
      await window.getByLabel("Home e widgets", { exact: true }).click();
      await window.locator('.moon-widget-setting[aria-label^="Relógio"] input[type="checkbox"]').evaluate(node => { const input = node as HTMLInputElement; input.checked = false; input.dispatchEvent(new Event("change", { bubbles: true })); });
      await window.getByLabel("Aplicar personalização").click();
      await expect.poll(() => window.evaluate(() => document.documentElement.dataset.moonTheme)).toBe("light");
      await expect.poll(() => window.evaluate(() => document.documentElement.dataset.moonSidebar)).toBe("right");
    } finally { await quitDesktop(application); }

    application = await launch();
    try {
      const restored = await shellWindow(application);
      await expect.poll(() => restored.evaluate(() => document.documentElement.dataset.moonTheme)).toBe("light");
      await expect.poll(() => restored.evaluate(() => document.documentElement.dataset.moonSidebar)).toBe("right");
      await expect(restored.locator('.moon-home-clock[data-widget="clock"]')).toHaveCount(0);
      const storedVersion = await restored.evaluate(() => JSON.parse(localStorage.getItem("moon:customization:v4") ?? "{}").version as number);
      expect(storedVersion).toBe(4);
    } finally { await quitDesktop(application); }
  } finally { await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
});

test("exports and imports customization through the real desktop bridge", async () => {
  const userData = await mkdtemp(join(tmpdir(), "moon-e2e-portability-"));
  const exportPath = join(userData, "moon-customization.json");
  const application = await electron.launch({ args: [...platformArguments, `--user-data-dir=${userData}`, "."], cwd: process.cwd(), env: { ...desktopEnv, NODE_ENV: "test", MOON_TEST_PROFILE_DIR: userData } });
  const child = application.process();
  try {
    const window = await shellWindow(application);
    await dismissOnboarding(window);
    await application.evaluate(({ dialog }, path) => {
      (globalThis as typeof globalThis & { moonOriginalSaveDialog?: PropertyDescriptor }).moonOriginalSaveDialog = Object.getOwnPropertyDescriptor(dialog, "showSaveDialog");
      Object.defineProperty(dialog, "showSaveDialog", {
        configurable: true,
        value: () => Promise.resolve({ canceled: false, filePath: path })
      });
      return true;
    }, exportPath);
    await window.getByLabel("Configurações", { exact: true }).click();
    await window.getByLabel("Aparência", { exact: true }).click();
    await selectValue(window, "Modo", "light");
    await window.getByLabel("Privacidade e dados", { exact: true }).click();
    await window.getByLabel("Exportar tudo").click();
    await expect.poll(async () => (await readFile(exportPath, "utf8")).includes('"moon-customization"')).toBe(true);

    await window.getByLabel("Aparência", { exact: true }).click();
    await selectValue(window, "Modo", "dark");
    await expect.poll(() => window.evaluate(() => document.documentElement.dataset.moonTheme)).toBe("dark");
    await application.evaluate(({ dialog }, path) => {
      (globalThis as typeof globalThis & { moonOriginalOpenDialog?: PropertyDescriptor }).moonOriginalOpenDialog = Object.getOwnPropertyDescriptor(dialog, "showOpenDialog");
      Object.defineProperty(dialog, "showOpenDialog", {
        configurable: true,
        value: () => Promise.resolve({ canceled: false, filePaths: [path] })
      });
      return true;
    }, exportPath);
    await window.getByLabel("Privacidade e dados", { exact: true }).click();
    await window.evaluate(() => { globalThis.confirm = () => true; });
    await window.getByLabel("Importar personalização").click();
    await expect.poll(() => window.evaluate(() => document.documentElement.dataset.moonTheme)).toBe("light");
    await window.getByLabel("Aplicar personalização").click();
  } finally {
    if (child.exitCode === null && child.signalCode === null) await application.evaluate(({ dialog }) => {
      const originals = globalThis as typeof globalThis & { moonOriginalSaveDialog?: PropertyDescriptor; moonOriginalOpenDialog?: PropertyDescriptor };
      for (const [name, descriptor] of [["showSaveDialog", originals.moonOriginalSaveDialog], ["showOpenDialog", originals.moonOriginalOpenDialog]] as const) {
        if (descriptor) Object.defineProperty(dialog, name, descriptor);
        else Reflect.deleteProperty(dialog, name);
      }
    }).catch(() => undefined);
    // Preserve the original crash/error instead of masking it with process()
    // after Playwright has already disposed the terminated application.
    if (child.exitCode === null && child.signalCode === null) await quitDesktop(application);
    await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});

test("keeps the Phase A chrome readable, reachable and unclipped across target viewports", async () => {
  const userData = await mkdtemp(join(tmpdir(), "moon-e2e-ergonomics-"));
  const application = await electron.launch({ args: [...platformArguments, `--user-data-dir=${userData}`, "."], cwd: process.cwd(), env: { ...desktopEnv, NODE_ENV: "test", MOON_TEST_PROFILE_DIR: userData } });
  try {
    const window = await shellWindow(application);
    await dismissOnboarding(window);
    for (const [width, height] of [[909, 1026], [1280, 800], [1440, 900], [1920, 1080]] as const) {
      await setViewport(application, window, width, height);
      await expect.poll(() => window.evaluate(() => ({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }))).toEqual({ width, scroll: width });
      const metrics = await window.evaluate(() => {
        const visible = (node: Element): node is HTMLElement => {
          if (!(node instanceof HTMLElement) || node.hidden || getComputedStyle(node).display === "none") return false;
          const rect = node.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        };
        const fontSizes = [...document.querySelectorAll(".moon-tab-title, .moon-omnibox, .moon-workspace-chip, .moon-shortcut-label")].filter(visible).map(node => Number.parseFloat(getComputedStyle(node).fontSize));
        const targets = [...document.querySelectorAll(".moon-rail-button, .moon-nav-button, .moon-add-tab, .moon-workspace-chip, .moon-home-search-button")].filter(visible).map(node => { const rect = node.getBoundingClientRect(); return Math.min(rect.width, rect.height); });
        const grid = document.querySelector(".moon-home-grid")?.getBoundingClientRect();
        return { minFont: Math.min(...fontSizes), minTarget: Math.min(...targets), gridLeft: grid?.left ?? -1, gridRight: grid?.right ?? Number.MAX_VALUE };
      });
      expect(metrics.minFont).toBeGreaterThanOrEqual(11);
      expect(metrics.minTarget).toBeGreaterThanOrEqual(31.9);
      expect(metrics.gridLeft).toBeGreaterThanOrEqual(0);
      expect(metrics.gridRight).toBeLessThanOrEqual(width);
    }
    await setViewport(application, window, 1280, 800); await window.getByLabel("Configurações", { exact: true }).click();
    for (const zoom of [0.8, 1, 1.25, 1.5]) {
      await window.evaluate(value => { document.documentElement.style.zoom = String(value); }, zoom);
      await expect(window.getByRole("dialog")).toBeVisible(); await expect(window.getByLabel("Aplicar personalização")).toBeVisible();
      await expect.poll(() => window.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    }
    await window.emulateMedia({ reducedMotion: "reduce" });
    expect(await window.evaluate(() => Number.parseFloat(getComputedStyle(document.querySelector(".moon-settings-modal")!).animationDuration || "0"))).toBeLessThanOrEqual(.001);
  } finally {
    await quitDesktop(application);
    await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});

test("pauses an animated local wallpaper and uses its static poster", async () => {
  const userData = await mkdtemp(join(tmpdir(), "moon-e2e-animated-wallpaper-"));
  const application = await electron.launch({ args: [...platformArguments, `--user-data-dir=${userData}`, "."], cwd: process.cwd(), env: { ...desktopEnv, NODE_ENV: "test", MOON_TEST_PROFILE_DIR: userData } });
  try {
    const window = await shellWindow(application); await dismissOnboarding(window);
    await window.getByLabel("Configurações", { exact: true }).click(); await window.getByLabel("Avançado", { exact: true }).click(); await window.getByLabel("Aparência", { exact: true }).click();
    await window.locator('input[type="file"][accept="image/png,image/jpeg,image/webp,image/gif"]').setInputFiles({ name: "moon-animated.gif", mimeType: "image/gif", buffer: Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64") });
    await expect.poll(() => window.evaluate(() => document.querySelector<HTMLElement>(".moon-home-wallpaper")?.dataset.playback)).toBe("running");
    await window.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(() => window.evaluate(() => ({ playback: document.querySelector<HTMLElement>(".moon-home-wallpaper")?.dataset.playback, fallback: document.querySelector<HTMLElement>(".moon-home-wallpaper")?.dataset.fallback, image: document.querySelector<HTMLElement>(".moon-home-wallpaper")?.style.backgroundImage ?? "" }))).toMatchObject({ playback: "paused", fallback: "poster" });
    expect(await window.evaluate(() => document.querySelector<HTMLElement>(".moon-home-wallpaper")?.style.backgroundImage)).toContain("data:image/webp");
    await window.emulateMedia({ reducedMotion: "no-preference" }); await window.getByLabel("Aplicar personalização").click(); const omnibox = window.getByPlaceholder("Pesquise ou digite um endereço"); await omnibox.fill("https://example.com/"); await window.getByLabel("Abrir endereço").click();
    await expect.poll(() => window.evaluate(() => document.querySelector<HTMLElement>(".moon-home-wallpaper")?.dataset.playback)).toBe("paused");
    await window.getByLabel("Página inicial", { exact: true }).click(); await expect.poll(() => window.evaluate(() => document.querySelector<HTMLElement>(".moon-home-wallpaper")?.dataset.playback)).toBe("running");
  } finally { await quitDesktop(application); await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
});

test("opens a real isolated private window and never restores it", async () => {
  const userData = await mkdtemp(join(tmpdir(), "moon-e2e-private-"));
  const launch = () => electron.launch({ args: [...platformArguments, `--user-data-dir=${userData}`, "."], cwd: process.cwd(), env: { ...desktopEnv, NODE_ENV: "test", MOON_TEST_PROFILE_DIR: userData } });
  try {
    let application = await launch();
    try {
      const normalWindow = await shellWindow(application);
      await dismissOnboarding(normalWindow);
      await normalWindow.evaluate(async () => {
        const bridge = (window as unknown as { moonBrowser: { mutateProfileData(value: unknown): Promise<void> } }).moonBrowser;
        await bridge.mutateProfileData({ type: "history:record", value: { id: "private-test-history", title: "Normal", url: "https://normal.test/", time: Date.now() } });
        await bridge.mutateProfileData({ type: "notes:save", content: "Nota do perfil normal" });
      });
      await normalWindow.keyboard.press("Control+Shift+N");
      await expect.poll(() => application.windows().filter(page => page.url().endsWith("/index.html")).length).toBe(2);
      const privateWindow = application.windows().filter(page => page.url().endsWith("/index.html")).find(page => page !== normalWindow)!;
      await expect(privateWindow.locator(".moon-private-badge")).toBeVisible();
      await expect.poll(() => privateWindow.evaluate(() => document.documentElement.dataset.moonPrivate)).toBe("on");
      const privateTabs = await privateWindow.evaluate(() => (window as unknown as { moonBrowser: { getTabs(): Promise<Array<{ private: boolean }>> } }).moonBrowser.getTabs());
      expect(privateTabs.length).toBeGreaterThan(0); expect(privateTabs.every(tab => tab.private)).toBe(true);
      const privateProfile = await privateWindow.evaluate(() => (window as unknown as { moonBrowser: { getProfileData(): Promise<{ history: unknown[]; notes: string }> } }).moonBrowser.getProfileData());
      expect(privateProfile.history).toEqual([]); expect(privateProfile.notes).toBe("");
      await privateWindow.getByLabel("Bloco de notas", { exact: true }).click();
      await expect(privateWindow.locator(".moon-notes-input")).toBeDisabled();
    } finally { await quitDesktop(application); }

    application = await launch();
    try {
      const restored = await shellWindow(application);
      const restoredTabs = await restored.evaluate(() => (window as unknown as { moonBrowser: { getTabs(): Promise<Array<{ private: boolean }>> } }).moonBrowser.getTabs());
      expect(restoredTabs.every(tab => !tab.private)).toBe(true);
    } finally { await quitDesktop(application); }
  } finally { await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
});

test("keeps local profile SQLite data and Chromium partitions isolated", async () => {
  const userData = await mkdtemp(join(tmpdir(), "moon-e2e-local-profiles-"));
  const application = await electron.launch({ args: [...platformArguments, `--user-data-dir=${userData}`, "."], cwd: process.cwd(), env: { ...desktopEnv, NODE_ENV: "test", MOON_TEST_PROFILE_DIR: userData } });
  try {
    const primary = await shellWindow(application); await dismissOnboarding(primary);
    const secondId = await primary.evaluate(async () => {
      const bridge = (window as unknown as { moonBrowser: {
        createLocalProfile(value: { name: string; avatar: string; color: string }): Promise<{ id: string }>;
        mutateProfileData(value: unknown): Promise<void>;
      } }).moonBrowser;
      await bridge.mutateProfileData({ type: "bookmark:save", value: { id: "only-default", title: "Default", url: "https://default.test/", time: Date.now() } });
      return (await bridge.createLocalProfile({ name: "Produto", avatar: "briefcase", color: "#2563eb" })).id;
    });
    await primary.evaluate(async id => (window as unknown as { moonBrowser: { openLocalProfile(id: string): Promise<unknown> } }).moonBrowser.openLocalProfile(id), secondId).catch(error => {
      if (!(error instanceof Error) || !error.message.includes("Target page, context or browser has been closed")) throw error;
    });
    await expect.poll(async () => {
      const pages = application.windows().filter(page => page.url().endsWith("/index.html"));
      const contexts = await Promise.all(pages.map(page => page.evaluate(() => (window as unknown as { moonBrowser: { getWindowContext(): Promise<{ profileId: string }> } }).moonBrowser.getWindowContext()).catch(() => undefined)));
      return contexts.some(context => context?.profileId === secondId);
    }).toBe(true);
    const product = application.windows().filter(page => page.url().endsWith("/index.html")).find(page => page !== primary)!;
    await dismissOnboarding(product);
    const productSnapshot = await product.evaluate(() => (window as unknown as { moonBrowser: { getProfileData(): Promise<{ bookmarks: Array<{ id: string }> }> } }).moonBrowser.getProfileData());
    expect(productSnapshot.bookmarks).toEqual([]);
    await product.evaluate(async () => (window as unknown as { moonBrowser: { mutateProfileData(value: unknown): Promise<void> } }).moonBrowser.mutateProfileData({ type: "bookmark:save", value: { id: "only-product", title: "Produto", url: "https://product.test/", time: Date.now() } }));
    expect(await application.evaluate(({ session, webContents }, partition) => webContents.getAllWebContents().some(contents => contents.session === session.fromPartition(partition)), `persist:profile:${secondId}:workspace:research`)).toBe(true);
    await product.evaluate(async () => (window as unknown as { moonBrowser: { openLocalProfile(id: string): Promise<unknown> } }).moonBrowser.openLocalProfile("default")).catch(error => {
      // Switching deliberately destroys the source window. The assertions below
      // still require the destination profile, its data and its partition.
      if (!(error instanceof Error) || !error.message.includes("Target page, context or browser has been closed")) throw error;
    });
    await expect.poll(async () => {
      const pages = application.windows().filter(page => page.url().endsWith("/index.html"));
      const contexts = await Promise.all(pages.map(page => page.evaluate(() => (window as unknown as { moonBrowser: { getWindowContext(): Promise<{ profileId: string }> } }).moonBrowser.getWindowContext()).catch(() => undefined)));
      return contexts.some(context => context?.profileId === "default" && context !== undefined);
    }).toBe(true);
    const restored = application.windows().filter(page => page.url().endsWith("/index.html")).find(page => page !== product)!;
    const primarySnapshot = await restored.evaluate(() => (window as unknown as { moonBrowser: { getProfileData(): Promise<{ bookmarks: Array<{ id: string }> }> } }).moonBrowser.getProfileData());
    expect(primarySnapshot.bookmarks.map(item => item.id)).toContain("only-default"); expect(primarySnapshot.bookmarks.map(item => item.id)).not.toContain("only-product");
    expect((await stat(join(userData, "moon.sqlite3"))).isFile()).toBe(true);
    expect((await stat(join(userData, "profiles", secondId, "moon.sqlite3"))).isFile()).toBe(true);
  } finally { await quitDesktop(application); await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
});

test("research reads real sources, saves notes and opt-in memory, and recovers after a crash", async () => {
  const userData = await mkdtemp(join(tmpdir(), "moon-e2e-research-"));
  const server = createServer((_request, response) => {
    response.setHeader("content-type", "text/html; charset=utf-8");
    response.end('<!doctype html><title>Estudo de energia</title><main><h1>Como as plantas usam a luz</h1><p>A fotossíntese converte energia luminosa em energia química nas plantas.</p><p>As plantas utilizam água e dióxido de carbono para produzir compostos orgânicos.</p><form><label>Dado pessoal <input value="segredo-de-teste"></label><span>nao-capturar-formulario</span></form><p hidden>nao-capturar-oculto</p></main>');
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/study`;
  const launch = () => electron.launch({ args: [...platformArguments, `--user-data-dir=${userData}`, "."], cwd: process.cwd(), env: { ...desktopEnv, NODE_ENV: "test", MOON_TEST_PROFILE_DIR: userData } });
  let application = await launch();
  try {
    let page = await shellWindow(application); await dismissOnboarding(page);
    await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.unmaximize());
    await setViewport(application, page, 1440, 900);
    await application.evaluate(async ({ session }) => { await session.fromPartition("persist:profile:default:workspace:area-a").cookies.set({ url: "https://example.com", name: "workspace-cookie", value: "preserved", expirationDate: Math.floor(Date.now() / 1000) + 86400 }); await session.fromPartition("persist:profile:default:workspace:area-a").cookies.flushStore(); });
    await page.evaluate(async () => {
      const bridge = (window as unknown as { moonBrowser: import("../../ui/browser-shell/contracts.js").MoonBrowserBridge }).moonBrowser;
      const config = structuredClone(await bridge.loadCustomization());
      await bridge.commitCustomization({ ...config, revision: config.revision + 1, global: { ...config.global, layout: { ...config.global.layout, drawer: { ...config.global.layout.drawer, width: 440 } } } });
    });
    await page.reload();
    await page.getByPlaceholder("Pesquise ou digite um endereço").fill(url); await page.getByLabel("Abrir endereço").click();
    await expect.poll(() => page.evaluate(async target => (await (window as unknown as { moonBrowser: import("../../ui/browser-shell/contracts.js").MoonBrowserBridge }).moonBrowser.getTabs()).some(t => t.url === target && t.title === "Estudo de energia"), url)).toBe(true);
    await page.getByLabel("Ferramentas do Moon", { exact: true }).click();
    await page.getByRole("button", { name: "Moon Research", exact: true }).click();
    await expect(page.getByText("Estudo de energia —", { exact: false })).toBeVisible();
    await application.evaluate(({dialog}) => {dialog.showMessageBox = async () => ({response: 0, checkboxChecked: false});});
    await page.getByLabel("Ler fontes selecionadas", { exact: true }).click();
    await expect(page.locator(".moon-research-status")).toContainText("Leitura cancelada");
    await application.evaluate(({dialog}) => {dialog.showMessageBox = async () => ({response: 1, checkboxChecked: false});});
    await page.getByLabel("Ler fontes selecionadas", { exact: true }).click();
    const result = page.getByLabel("Resultado com fontes em Markdown");
    await expect(result).toHaveValue(/fotossíntese/);
    const content = await result.inputValue(); expect(content).toContain(url); expect(content).not.toContain("segredo-de-teste"); expect(content).not.toContain("nao-capturar");
    await page.getByLabel("Salvar como nota", { exact: true }).click();
    await expect(page.locator(".moon-research-status")).toContainText("Nota salva");
    await page.locator(".moon-drawer-body").evaluate(node => { node.scrollTop = 0; });
    await page.locator(".moon-drawer").screenshot({ path: test.info().outputPath("research.png") });
    await page.getByLabel("O que o Moon lembra sobre mim?", { exact: true }).click();
    await page.getByLabel("Sessões", { exact: true }).check();
    await expect(page.locator(".moon-research")).toHaveAttribute("aria-busy", "false");
    await page.getByLabel("Nome da lembrança", { exact: true }).fill("Sessão de biologia");
    await page.getByLabel("Categoria da lembrança", { exact: true }).selectOption("sessions");
    await page.getByLabel("Guardar lembrança", { exact: true }).click();
    await expect(page.getByText("Sessão de biologia · expira", { exact: false })).toBeVisible();
    await page.getByText("Sessão de biologia · expira", { exact: false }).click();
    await page.evaluate(async target => {
      const bridge = (window as unknown as { moonBrowser: import("../../ui/browser-shell/contracts.js").MoonBrowserBridge }).moonBrowser;
      const tab = (await bridge.getTabs()).find(t => t.url === target); if (tab) await bridge.closeTab(tab.id);
    }, url);
    await page.getByLabel("Retomar Sessão de biologia", { exact: true }).click();
    await expect(page.locator(".moon-research-status")).toContainText("1 abas restauradas");
    await page.getByLabel("Retomar Sessão de biologia", { exact: true }).click();
    await expect(page.locator(".moon-research-status")).toContainText("0 abas restauradas");
    await page.locator(".moon-drawer").screenshot({ path: test.info().outputPath("memory.png") });
    const crossWorkspace = await page.evaluate(async () => {
      const bridge = (window as unknown as { moonBrowser: import("../../ui/browser-shell/contracts.js").MoonBrowserBridge }).moonBrowser;
      const tabs = await bridge.getTabs();
      try { await bridge.captureResearch!("other", [tabs[0]!.id]); return false; } catch { return true; }
    }); expect(crossWorkspace).toBe(true);
    const child = application.process(); const exited = new Promise<void>(resolve => child.once("exit", () => resolve())); await application.evaluate(({ app }) => app.exit(1)).catch(() => undefined); await exited;
    application = await launch(); page = await shellWindow(application);
    if (await page.getByLabel("Pular configuração inicial").waitFor({ state: "visible", timeout: 1000 }).then(() => true).catch(() => false)) await page.getByLabel("Pular configuração inicial").click();
    await page.getByLabel("Ferramentas do Moon", { exact: true }).click();
    await page.getByRole("button", { name: "Moon Research", exact: true }).click();
    await expect(page.locator(".moon-research")).toBeVisible();
    await page.getByLabel("O que o Moon lembra sobre mim?", { exact: true }).click();
    await expect(page.getByText("Sessão de biologia · expira", { exact: false })).toBeVisible();
    await page.getByLabel("Fechar painel", { exact: true }).click();
    await page.keyboard.press("Control+Shift+P"); await page.getByLabel("Buscar na Central de comandos").fill("Trechos principais");
    await expect(page.locator('.moon-command-result[data-kind="note"]')).toBeVisible();
    await page.keyboard.press("Enter"); await expect(page.locator(".moon-drawer-title")).toHaveText("Bloco de notas");
    await page.locator(".moon-drawer").screenshot({ path: test.info().outputPath("study-note.png") });
    const privatePagePromise = application.waitForEvent("window");
    await page.evaluate(() => (window as unknown as { moonBrowser: import("../../ui/browser-shell/contracts.js").MoonBrowserBridge }).moonBrowser.createPrivateWindow());
    const privatePage = await privatePagePromise; await privatePage.waitForLoadState();
    await expect.poll(() => privatePage.evaluate(async () => {
      const bridge = (window as unknown as { moonBrowser: import("../../ui/browser-shell/contracts.js").MoonBrowserBridge }).moonBrowser;
      try { await bridge.loadResearchMemory!("research"); return false; } catch { return true; }
    })).toBe(true);
  } finally { await quitDesktop(application); await new Promise<void>(resolve => server.close(() => resolve())); await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
});

test("page keyboard zoom is separate from Ctrl wheel UI zoom and the titlebar is integrated", async () => {
  const { createServer } = await import("node:http");
  const server = createServer((_request, response) => response.end("<!doctype html><h1>Zoom regression</h1>"));
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  const url = `http://127.0.0.1:${port}/`;
  const userData = await mkdtemp(join(tmpdir(), "moon-e2e-zoom-"));
  const application = await electron.launch({ args: [...platformArguments, `--user-data-dir=${userData}`, "."], cwd: process.cwd(), env: { ...desktopEnv, NODE_ENV: "test", MOON_TEST_PROFILE_DIR: userData } });
  try {
    const shell = await shellWindow(application);
    await dismissOnboarding(shell);
    await expect(shell.getByLabel("Minimizar janela", { exact: true })).toBeVisible();
    await shell.getByLabel("Configurações", { exact: true }).click();
    await shell.getByLabel("Aparência", { exact: true }).click();
    await shell.getByLabel("Usar Aurora", { exact: true }).click();
    await shell.getByLabel("Aplicar personalização", { exact: true }).click();
    await expect(shell.locator("html")).toHaveAttribute("data-moon-wallpaper-chrome", "on");
    await shell.evaluate(async () => {
      const background = getComputedStyle(document.querySelector(".moon-shell-wallpaper .moon-home-wallpaper")!).backgroundImage;
      const image = new Image(); image.src = JSON.parse(background.slice(4, -1)) as string; await image.decode();
    });
    await shell.screenshot({ path: "test-results/continuous-wallpaper-initial.png" });
    await shell.evaluate(async target => { await (window as unknown as { moonBrowser: { createTab(url: string): Promise<unknown> } }).moonBrowser.createTab(target); }, url);
    const factors = () => application.evaluate(({ BrowserWindow, webContents }, target) => ({ shell: BrowserWindow.getAllWindows()[0]!.webContents.getZoomFactor(), page: webContents.getAllWebContents().find(contents => contents.getURL() === target)?.getZoomFactor() }), url);
    await expect.poll(async () => (await factors()).page).toBe(1);
    await application.evaluate(({ webContents }, target) => { const page = webContents.getAllWebContents().find(contents => contents.getURL() === target)!; page.sendInputEvent({ type: "keyDown", keyCode: "=", modifiers: ["control"] }); page.sendInputEvent({ type: "keyUp", keyCode: "=", modifiers: ["control"] }); }, url);
    await expect.poll(async () => Math.round(((await factors()).page ?? 0) * 100) / 100).toBe(1.1);
    expect((await factors()).shell).toBe(1);
    const guest = application.context().pages().find(page => page.url() === url)!;
    expect(guest).toBeDefined();
    await guest.keyboard.down("Control");
    await guest.mouse.move(40, 60);
    await guest.mouse.wheel(0, -120);
    await guest.keyboard.up("Control");
    await expect.poll(() => shell.evaluate(() => window.devicePixelRatio)).not.toBe(1);
    expect(Math.round(((await factors()).page ?? 0) * 100) / 100).toBe(1.1);
    await shell.getByLabel("Página inicial", { exact: true }).click();
    await expect(shell.locator(".moon-home")).toBeVisible();
    const controls = await shell.getByLabel("Fechar janela", { exact: true }).boundingBox();
    expect(controls!.x + controls!.width).toBeLessThanOrEqual(await shell.evaluate(() => window.innerWidth + 1));
    const screenshot = await application.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0]!.webContents.capturePage()).toPNG().toString("base64"));
    const { writeFile } = await import("node:fs/promises");
    await writeFile("test-results/continuous-wallpaper.png", Buffer.from(screenshot, "base64"));
  } finally { await quitDesktop(application); server.close(); await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
});

test("rejects privileged IPC after a registered shell is navigated to a remote page", async () => {
  const userData = await mkdtemp(join(tmpdir(), "moon-ipc-boundary-"));
  const fixture = await startBrowserLifecycleFixture();
  const application = await electron.launch({ args: [...platformArguments, `--user-data-dir=${userData}`, "."], cwd: process.cwd(), env: { ...desktopEnv, NODE_ENV: "test", MOON_TEST_PROFILE_DIR: userData } });
  try {
    const page = await shellWindow(application); await dismissOnboarding(page);
    await application.evaluate(async ({ BrowserWindow }, url) => { await BrowserWindow.getAllWindows()[0]!.loadURL(url); }, fixture.origin);
    const result = await page.evaluate(async () => {
      const bridge = (window as unknown as { moonBrowser: { getTabs(): Promise<unknown> } }).moonBrowser;
      try { await bridge.getTabs(); return "allowed"; } catch (error) { return String(error); }
    });
    expect(result).toContain("IPC origin");
  } finally { await quitDesktop(application); await fixture.close(); await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
});

test("manages workspace metadata and deletes populated areas without orphan tabs", async () => {
  const userData = await mkdtemp(join(tmpdir(), "moon-areas-"));
  const launch = () => electron.launch({ args: [...platformArguments, `--user-data-dir=${userData}`, "."], cwd: process.cwd(), env: { ...desktopEnv, NODE_ENV: "test", MOON_TEST_PROFILE_DIR: userData } });
  let application = await launch();
  try {
    const page = await shellWindow(application); await dismissOnboarding(page);
    await application.evaluate(async ({ session }) => { await session.fromPartition("persist:profile:default:workspace:area-a").cookies.set({ url: "https://example.com", name: "workspace-cookie", value: "preserved", expirationDate: Math.floor(Date.now() / 1000) + 86400 }); await session.fromPartition("persist:profile:default:workspace:area-a").cookies.flushStore(); });
    await application.evaluate(({dialog}) => {dialog.showMessageBox = async () => ({response: 1, checkboxChecked: false});});
    await page.evaluate(async () => {
      const bridge = (window as unknown as { moonBrowser: {
        mutateProfileData(value: unknown): Promise<void>; createTab(url: string, area: string): Promise<unknown>;
      } }).moonBrowser;
      await bridge.mutateProfileData({ type: "workspace:save", value: { id: "area-a", name: "Estudos", position: 0, color: "#123456", icon: "📚" } });
      await bridge.mutateProfileData({ type: "workspace:save", value: { id: "area-b", name: "Pesquisa", position: 1 } });
      await bridge.createTab("https://example.com", "area-a");
      await bridge.mutateProfileData({ type: "workspace:save", value: { id: "area-a", name: "Arquivada", position: 0, archived: true } });
      await bridge.mutateProfileData({ type: "workspace:save", value: { id: "area-a", name: "Restaurada", position: 0, archived: false } });
      await bridge.mutateProfileData({ type: "workspace:delete", id: "area-a", tabs: "move", targetId: "area-b" });
    });
    const readState = (page: Page) => page.evaluate(async () => {
      const bridge = (window as unknown as { moonBrowser: { getProfileData(): Promise<{ workspaces: { id: string }[] }>; getTabs(): Promise<{ workspaceId?: string }[]> } }).moonBrowser;
      return { areas: (await bridge.getProfileData()).workspaces, tabs: await bridge.getTabs() };
    });
    const first = await readState(page); expect(first.areas.some(area => area.id === "area-a")).toBe(false); expect(first.tabs.some(tab => tab.workspaceId === "area-b")).toBe(true); expect(first.tabs.some(tab => tab.workspaceId === "area-a")).toBe(false);
    await quitDesktop(application); application = await launch(); const restored = await readState(await shellWindow(application));
    expect(restored.tabs.every(tab => restored.areas.some(area => area.id === tab.workspaceId))).toBe(true);
    const cookies = await application.evaluate(async ({ webContents }) => {
      const contents = webContents.getAllWebContents().find(contents => { try { return new URL(contents.getURL()).origin === "https://example.com"; } catch { return false; } });
      return contents ? contents.session.cookies.get({ name: "workspace-cookie" }) : [];
    });
    expect(cookies.some(cookie => cookie.value === "preserved")).toBe(true);
  } finally { await quitDesktop(application); await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
});

test("keeps manual update status and official releases accessible without a newer version", async () => {
  const userData = await mkdtemp(join(tmpdir(), "moon-update-status-"));
  const application = await electron.launch({ args: [...platformArguments, `--user-data-dir=${userData}`, "."], cwd: process.cwd(), env: { ...desktopEnv, NODE_ENV: "test", MOON_TEST_PROFILE_DIR: userData, MOON_TEST_OFFLINE: "1" } });
  try {
    await application.evaluate(({ shell }) => {
      Object.defineProperty(shell, "openExternal", { configurable: true, value: (url: string) => { (globalThis as unknown as { checkedUpdateUrl: string }).checkedUpdateUrl = url; return Promise.resolve(); } });
    });
    const page = await shellWindow(application); await dismissOnboarding(page);
    const entry = page.locator(".moon-update-entry"); await expect(entry).toBeVisible();
    await entry.click();
    const notice = page.getByLabel("Estado das atualizações", { exact: true });
    await expect(notice).toContainText("Nenhuma atualização mais recente foi publicada");
    await notice.getByLabel("Abrir lançamentos oficiais do Moon").click();
    expect(await application.evaluate(() => (globalThis as unknown as { checkedUpdateUrl: string }).checkedUpdateUrl)).toBe("https://github.com/heitgh/Moon-browser/releases");
    await page.evaluate(() => (window as unknown as { moonBrowser: import("../../ui/browser-shell/contracts.js").MoonBrowserBridge }).moonBrowser.createPrivateWindow());
    await expect.poll(() => application.windows().filter(candidate => candidate.url().endsWith("/index.html")).length).toBe(2);
    const privatePage = application.windows().find(candidate => candidate !== page && candidate.url().endsWith("/index.html"))!;
    const privateSkip = privatePage.getByLabel("Pular configuração inicial");
    if (await privateSkip.waitFor({ state: "visible", timeout: 1_000 }).then(() => true).catch(() => false)) await privateSkip.click();
    await privatePage.locator(".moon-update-entry").click();
    const privateNotice = privatePage.getByLabel("Estado das atualizações", { exact: true });
    await expect(privateNotice).toContainText("Verificação e instalação nativa exigem uma janela normal");
    await privateNotice.getByLabel("Abrir lançamentos oficiais do Moon").click();
    expect(await application.evaluate(() => (globalThis as unknown as { checkedUpdateUrl: string }).checkedUpdateUrl)).toBe("https://github.com/heitgh/Moon-browser/releases");
  } finally { await quitDesktop(application); await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
});

test("shows failed automatic checks and recovers through the update button", async () => {
  const userData = await mkdtemp(join(tmpdir(), "moon-update-offline-"));
  const application = await electron.launch({ args: [...platformArguments, `--user-data-dir=${userData}`, "."], cwd: process.cwd(), env: { ...desktopEnv, NODE_ENV: "test", MOON_TEST_PROFILE_DIR: userData, MOON_TEST_OFFLINE: "0" } });
  try {
    await application.evaluate(() => { globalThis.fetch = () => Promise.reject(new Error("offline")); });
    const page = await shellWindow(application); await dismissOnboarding(page);
    const entry = page.locator(".moon-update-entry");
    await expect(entry).toHaveAttribute("aria-label", "Falha ao verificar atualizações; tentar novamente");
    await entry.click();
    const notice = page.getByLabel("Estado das atualizações", { exact: true });
    await expect(notice).toContainText("Não foi possível verificar atualizações");
    await application.evaluate(() => { globalThis.fetch = () => Promise.resolve(new Response("[]")); });
    await entry.click();
    await expect(notice).toContainText("Nenhuma atualização mais recente foi publicada");
    await expect(entry).toHaveAttribute("aria-label", "Verificar atualizações");
  } finally { await quitDesktop(application); await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
});

test("shows checked release notes, defers updates and opens only the checked release", async () => {
  const userData = await mkdtemp(join(tmpdir(), "moon-updates-"));
  const application = await electron.launch({ args: [...platformArguments, `--user-data-dir=${userData}`, "."], cwd: process.cwd(), env: { ...desktopEnv, NODE_ENV: "test", MOON_TEST_PROFILE_DIR: userData, MOON_TEST_OFFLINE: "0" } });
  try {
    await application.evaluate(({ shell }) => {
      globalThis.fetch = () => Promise.resolve(new Response(JSON.stringify([{ tag_name: "v99.0.0", html_url: "https://github.com/heitgh/Moon-browser/releases/tag/v99.0.0", body: "Novidades de teste", draft: false, published_at: "2030-01-01T00:00:00Z" }])));
      Object.defineProperty(shell, "openExternal", { configurable: true, value: (url: string) => { (globalThis as unknown as { checkedUpdateUrl: string }).checkedUpdateUrl = url; return Promise.resolve(); } });
    });
    const page = await shellWindow(application); await dismissOnboarding(page);
    const notice = page.getByLabel("Atualização disponível", { exact: true }); await expect(notice).toContainText("v99.0.0"); await expect(notice).toContainText("Novidades de teste");
    const entry = page.locator(".moon-update-entry"); await expect(entry).toHaveAttribute("aria-label", "Atualização Moon v99.0.0 disponível");
    // Dismiss the browsing-surface notice before opening the modal settings overlay.
    await page.getByLabel("Adiar atualização", { exact: true }).click(); await expect(notice).toHaveCount(0); await expect(entry).toHaveClass(/has-update/);
    await page.getByLabel("Configurações", { exact: true }).click(); await page.getByLabel("Privacidade e dados", { exact: true }).click();
    await page.getByLabel("Verificar atualizações", { exact: true }).click(); await page.getByLabel("Abrir página oficial da atualização", { exact: true }).click();
    expect(await application.evaluate(() => (globalThis as unknown as { checkedUpdateUrl: string }).checkedUpdateUrl)).toBe("https://github.com/heitgh/Moon-browser/releases/tag/v99.0.0");
  } finally { await quitDesktop(application); await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
});

test("records a local many-tab memory sample without crashing renderers", async () => {
  const userData = await mkdtemp(join(tmpdir(), "moon-many-tabs-")); const fixture = await startBrowserLifecycleFixture();
  const application = await electron.launch({ args: [...platformArguments, `--user-data-dir=${userData}`, "."], cwd: process.cwd(), env: { ...desktopEnv, NODE_ENV: "test", MOON_TEST_PROFILE_DIR: userData, MOON_LOCAL_DIAGNOSTICS: "1", MOON_TEST_OFFLINE: "1" } });
  try {
    const page = await shellWindow(application); await dismissOnboarding(page);
    const before = await application.evaluate(({ app }) => app.getAppMetrics().reduce((sum, item) => sum + item.memory.workingSetSize, 0));
    await page.evaluate(async url => { const bridge = (window as unknown as { moonBrowser: { createTab(url: string, workspaceId: string): Promise<unknown> } }).moonBrowser; for (let i = 0; i < 20; i++) await bridge.createTab(`${url}/?tab=${i}`, "research"); }, fixture.origin);
    const sample = await application.evaluate(({ app, webContents }) => ({ workingSetKiB: app.getAppMetrics().reduce((sum, item) => sum + item.memory.workingSetSize, 0), contents: webContents.getAllWebContents().length, crashed: webContents.getAllWebContents().some(contents => contents.isCrashed()) }));
    expect(sample.crashed).toBe(false); expect(sample.contents).toBeGreaterThanOrEqual(21);
    const samplePath = test.info().outputPath("memory-sample.json");
    await writeFile(samplePath, JSON.stringify({ beforeKiB: before, ...sample }));
    await test.info().attach("local-memory-sample", { path: samplePath, contentType: "application/json" });
  } finally { await quitDesktop(application); await fixture.close(); await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
});

// Nexus Inc. — real streamed download stays visible while a remote WebContentsView is active.
test("shows a live download shelf beneath the browsing surface", async () => {
  const directory = await mkdtemp(join(tmpdir(), "moon-download-shelf-"));
  const server = createServer((request, response) => {
    if (request.url !== "/file") { response.end("<!doctype html><h1>Download fixture</h1>"); return; }
    response.writeHead(200, { "content-type": "application/octet-stream", "content-disposition": 'attachment; filename="progress-test.bin"', "content-length": 20 * 16384 });
    let count = 0;
    const timer = setInterval(() => { response.write(Buffer.alloc(16384)); if (++count === 20) { clearInterval(timer); response.end(); } }, 100);
    response.once("close", () => clearInterval(timer));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const application = await electron.launch({ args: [...platformArguments, `--user-data-dir=${directory}`, "."], env: { ...desktopEnv, NODE_ENV: "test", MOON_TEST_PROFILE_DIR: directory } });
  try {
    const shell = await shellWindow(application); await dismissOnboarding(shell);
    await shell.getByPlaceholder("Pesquise ou digite um endereço").fill(origin);
    await shell.getByLabel("Abrir endereço").click();
    await expect.poll(() => application.evaluate(({ webContents }, url) => webContents.getAllWebContents().some(wc => wc.getURL().startsWith(url)), origin)).toBe(true);
    await application.evaluate(({ webContents }, args) => {
      const target = webContents.getAllWebContents().find(wc => wc.getURL().startsWith(args.origin))!;
      target.session.once("will-download", (_event, item) => item.setSavePath(args.path));
      target.downloadURL(`${args.origin}/file`);
    }, { origin, path: join(directory, "progress-test.bin") });
    const shelf = shell.getByLabel("Acompanhamento de downloads", { exact: true });
    await expect(shelf).toBeVisible(); await expect(shelf).toContainText("progress-test.bin");
    await expect(shelf.getByRole("progressbar")).toBeVisible();
    await expect(shelf).toContainText("Concluído");
    const geometry = await shell.evaluate(() => ({ shelf: document.querySelector(".moon-download-shelf")!.getBoundingClientRect().top, viewport: document.querySelector(".moon-browser-viewport")!.getBoundingClientRect().bottom }));
    expect(geometry.viewport).toBeLessThanOrEqual(geometry.shelf + 1);
  } finally { await quitDesktop(application); await new Promise<void>(resolve => server.close(() => resolve())); await rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
});

test("keeps the new tab button after the last tab when the strip overflows", async () => {
  const userData = await mkdtemp(join(tmpdir(), "moon-e2e-tab-strip-"));
  const application = await electron.launch({
    args: [...platformArguments, `--user-data-dir=${userData}`, "."],
    cwd: process.cwd(),
    env: { ...desktopEnv, NODE_ENV: "test", MOON_TEST_PROFILE_DIR: userData }
  });
  try {
    const page = await shellWindow(application);
    await dismissOnboarding(page);
    await setViewport(application, page, 800, 720);
    const strip = page.locator(".moon-tabs-list");
    const tabs = strip.locator(".moon-tab");
    const add = strip.getByRole("button", { name: "Nova aba (Ctrl+T)", exact: true });
    const initialWidth = await tabs.first().evaluate(tab => tab.getBoundingClientRect().width);

    for (let count = 2; count <= 16; count++) {
      await add.click();
      await expect(tabs).toHaveCount(count);
    }

    expect(await tabs.first().evaluate(tab => tab.getBoundingClientRect().width)).toBeLessThan(initialWidth);
    await expect(strip.locator(".moon-tab + .moon-add-tab:last-child")).toHaveCount(1);
    await expect.poll(() => strip.evaluate(node => node.scrollWidth > node.clientWidth && node.scrollLeft > 0)).toBe(true);
    await expect(add).toBeInViewport();
    await strip.hover();
    await page.mouse.wheel(0, -3000);
    await expect.poll(() => strip.evaluate(node => node.scrollLeft)).toBe(0);
  } finally {
    await quitDesktop(application);
    await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
