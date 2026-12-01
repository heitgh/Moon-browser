// Dublês mínimos para exercitar o ElectronBrowserManager sem Electron de verdade.
// Cada teste faz o seu próprio vi.mock("electron"), porque o mock é içado por módulo.
import { EventEmitter } from "node:events";
import { vi } from "vitest";

export function fakeContents() {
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
    findInPage: vi.fn(() => 1),
    stopFindInPage: vi.fn(),
    // Assinatura do Electron: print(options, callback(success, reason)). O
    // dublê padrão "imprime" com sucesso; testes que querem cancelamento ou
    // falha substituem com vi.fn. Sem isto, atribuir `contents.print` no teste
    // era erro de tipo que só um typecheck sem cache incremental revela.
    print: vi.fn((_options: unknown, callback?: (success: boolean, reason?: string) => void) => callback?.(true)),
    session: {
      getUserAgent: () => "Mozilla/5.0 Electron/45.4.1 MoonBrowser/0.6.0",
      setUserAgent: vi.fn(),
      setPermissionRequestHandler: vi.fn(),
      setPermissionCheckHandler: vi.fn(),
      webRequest: { onBeforeSendHeaders: vi.fn(), onHeadersReceived: vi.fn() }
    },
    navigationHistory: { canGoBack: () => false, canGoForward: () => false }
  });
}

export type FakeContents = ReturnType<typeof fakeContents>;

export function fakeWindow() {
  const shell = Object.assign(new EventEmitter(), { isDestroyed: () => false, send: vi.fn() });
  return Object.assign(new EventEmitter(), {
    isDestroyed: () => false,
    webContents: shell,
    contentView: { addChildView: vi.fn(), removeChildView: vi.fn() },
    getContentBounds: () => ({ x: 0, y: 0, width: 1280, height: 800 })
  });
}

export function fakeWindows(window: ReturnType<typeof fakeWindow>) {
  return {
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
}

/** Mock de `electron` suficiente para `createTab`. Use dentro de vi.mock. */
export function electronMock(contents: () => unknown) {
  return {
    app: { getAppPath: () => "/moon", quit: vi.fn() },
    WebContentsView: class {
      webContents = contents();
      setVisible(): void {}
      setBounds(): void {}
      setBorderRadius(): void {}
    }
  };
}
