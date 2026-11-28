import { EventEmitter } from "node:events";
import { expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({ contents: undefined as unknown }));

vi.mock("electron", () => ({
  app: { getAppPath: () => "/moon", quit: vi.fn() },
  WebContentsView: class {
    webContents = fixture.contents;
    setVisible(): void {}
    setBounds(): void {}
    setBorderRadius(): void {}
  }
}));

import { ElectronBrowserManager } from "../../apps/desktop/electron/browser/browser-manager.js";
import type { WindowManager } from "../../apps/desktop/electron/main/window-manager.js";

/**
 * A barra de endereço é fronteira de confiança: só o frame principal pode escrevê-la.
 * Um subframe (iframe de terceiro, anúncio, widget embutido) que navegue ou falhe
 * não pode mudar a URL que o usuário vê, senão phishing fica trivial. SEC01.
 */
function fakeContents() {
  return Object.assign(new EventEmitter(), {
    isDestroyed: () => false,
    getURL: () => "about:blank",
    getTitle: () => "",
    isLoading: () => false,
    loadURL: vi.fn(async () => undefined),
    focus: vi.fn(),
    setUserAgent: vi.fn(),
    getUserAgent: () => "Mozilla/5.0",
    setWindowOpenHandler: vi.fn(),
    setVisualZoomLevelLimits: vi.fn(async () => undefined),
    setZoomFactor: vi.fn(),
    getZoomFactor: () => 1,
    close: vi.fn(),
    session: { getUserAgent: () => "Mozilla/5.0 Electron/45.4.1 MoonBrowser/0.6.0", setUserAgent: vi.fn(), setPermissionRequestHandler: vi.fn(), setPermissionCheckHandler: vi.fn(), webRequest: { onBeforeSendHeaders: vi.fn(), onHeadersReceived: vi.fn() } },
    navigationHistory: { canGoBack: () => false, canGoForward: () => false }
  });
}

async function harness() {
  const contents = fakeContents();
  fixture.contents = contents;
  const shell = Object.assign(new EventEmitter(), { isDestroyed: () => false, send: vi.fn() });
  const window = Object.assign(new EventEmitter(), {
    isDestroyed: () => false,
    webContents: shell,
    contentView: { addChildView: vi.fn(), removeChildView: vi.fn() },
    getContentBounds: () => ({ x: 0, y: 0, width: 1280, height: 800 })
  });
  const windows = {
    require: () => window,
    get: () => window,
    profileId: () => "profile",
    isGuest: () => false,
    isPrivate: () => false,
    idForWebContents: () => "window",
    create: vi.fn(),
    close: vi.fn(),
    focus: vi.fn()
  };
  const manager = new ElectronBrowserManager(windows as unknown as WindowManager);
  const tab = await manager.createTab("window");
  return { manager, contents, tab };
}

it("ignores in-page navigation reported by a subframe and keeps the main-frame URL", async () => {
  const { manager, contents, tab } = await harness();
  const trusted = "moon://newtab";

  contents.emit("did-navigate-in-page", {}, "https://evil.example/login", false);

  expect((await manager.getTabs("window")).find(entry => entry.id === tab.id)?.url).toBe(trusted);
});

it("adopts in-page navigation reported by the main frame", async () => {
  const { manager, contents, tab } = await harness();

  contents.emit("did-navigate-in-page", {}, "https://example.com/page#section", true);

  expect((await manager.getTabs("window")).find(entry => entry.id === tab.id)?.url).toBe("https://example.com/page#section");
});

it("ignores a failed subframe load and never rewrites the address bar with its URL", async () => {
  const { manager, contents, tab } = await harness();
  const trusted = "moon://newtab";

  contents.emit("did-fail-load", {}, -105, "ERR_NAME_NOT_RESOLVED", "https://tracker.example/pixel", false);

  expect((await manager.getTabs("window")).find(entry => entry.id === tab.id)?.url).toBe(trusted);
});
