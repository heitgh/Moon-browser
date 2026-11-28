import { expect, it, vi } from "vitest";
import { fakeContents, fakeWindow, fakeWindows } from "../fixtures/browser-manager-harness.js";

const fixture = vi.hoisted(() => ({ contents: undefined as unknown }));

vi.mock("electron", async () => {
  const { electronMock } = await import("../fixtures/browser-manager-harness.js");
  return electronMock(() => fixture.contents);
});

import { ElectronBrowserManager } from "../../apps/desktop/electron/browser/browser-manager.js";
import type { WindowManager } from "../../apps/desktop/electron/main/window-manager.js";
import type { FindInPageResult } from "../../packages/ipc/find-in-page-contract.js";

async function harness() {
  const contents = fakeContents();
  fixture.contents = contents;
  const manager = new ElectronBrowserManager(fakeWindows(fakeWindow()) as unknown as WindowManager);
  const tab = await manager.createTab("window", { url: "https://example.com/" });
  const seen: FindInPageResult[] = [];
  const stop = manager.onFindResult(result => { seen.push(result); });
  return { manager, contents, tab, seen, stop };
}

it("forwards the query to the page with the caller's direction and case sensitivity", async () => {
  const { manager, contents, tab } = await harness();

  manager.findInPage({ tabId: tab.id, text: "moon", forward: false, matchCase: true, findNext: true });

  expect(contents.findInPage).toHaveBeenCalledExactlyOnceWith("moon", { forward: false, matchCase: true, findNext: true });
});

it("publishes the page's match count to the shell", async () => {
  const { contents, tab, seen } = await harness();

  contents.emit("found-in-page", {}, { requestId: 1, activeMatchOrdinal: 2, matches: 7, finalUpdate: true });

  expect(seen).toEqual([{ tabId: tab.id, activeMatch: 2, matches: 7, final: true }]);
});

it("clears the counter when the page navigates, so no stale count survives the new document", async () => {
  const { contents, tab, seen } = await harness();
  contents.emit("found-in-page", {}, { requestId: 1, activeMatchOrdinal: 2, matches: 7, finalUpdate: true });

  contents.emit("did-navigate", {}, "https://example.com/other");

  expect(seen.at(-1)).toEqual({ tabId: tab.id, activeMatch: 0, matches: 0, final: true });
});

it("stops the search with the requested selection behaviour", async () => {
  const { manager, contents, tab } = await harness();

  manager.stopFindInPage({ tabId: tab.id, action: "keepSelection" });

  expect(contents.stopFindInPage).toHaveBeenCalledExactlyOnceWith("keepSelection");
});

it("refuses to search a tab this manager does not own", async () => {
  const { manager } = await harness();

  expect(() => manager.findInPage({ tabId: "ghost", text: "moon", forward: true, matchCase: false, findNext: false })).toThrow();
  expect(() => manager.stopFindInPage({ tabId: "ghost", action: "clearSelection" })).toThrow();
});

it("stops delivering results after the listener unsubscribes", async () => {
  const { contents, seen, stop } = await harness();

  stop();
  contents.emit("found-in-page", {}, { requestId: 1, activeMatchOrdinal: 1, matches: 1, finalUpdate: true });

  expect(seen).toEqual([]);
});
