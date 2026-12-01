import { expect, it, vi } from "vitest";
import { fakeContents, fakeWindow, fakeWindows } from "../fixtures/browser-manager-harness.js";

const fixture = vi.hoisted(() => ({ contents: undefined as unknown }));

vi.mock("electron", async () => {
  const { electronMock: build } = await import("../fixtures/browser-manager-harness.js");
  return build(() => fixture.contents);
});

import { ElectronBrowserManager } from "../../apps/desktop/electron/browser/browser-manager.js";
import type { WindowManager } from "../../apps/desktop/electron/main/window-manager.js";

/**
 * A barra de endereço é fronteira de confiança: só o frame principal pode escrevê-la.
 * Um subframe (iframe de terceiro, anúncio, widget embutido) que navegue ou falhe
 * não pode mudar a URL que o usuário vê, senão phishing fica trivial. SEC01.
 */
async function harness() {
  const contents = fakeContents();
  fixture.contents = contents;
  const windows = fakeWindows(fakeWindow());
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
