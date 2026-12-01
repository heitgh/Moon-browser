import { describe, expect, it, vi } from "vitest";
import { registerBrowserIpc } from "../../apps/desktop/electron/ipc/browser-ipc.js";
import type { IpcHandler, IpcRouter } from "../../apps/desktop/electron/ipc/ipc-router.js";
import type { WindowManager } from "../../apps/desktop/electron/main/window-manager.js";
import type { BrowserApplicationApi } from "../../apps/desktop/application/browser-application-service.js";
import { FIND_TEXT_MAX_LENGTH } from "../../packages/ipc/find-in-page-contract.js";

function harness() {
  const handlers = new Map<string, IpcHandler>();
  const frame = {};
  const event = { sender: { mainFrame: frame }, senderFrame: frame } as Electron.IpcMainInvokeEvent;
  const findInPage = vi.fn();
  const stopFindInPage = vi.fn();
  const windows = { idForWebContents: () => "window", isPrivate: () => false, isGuest: () => false, profileId: () => "profile", require: () => ({}) };
  const browser = { ownsTab: (tabId: string, windowId: string) => tabId === "tab" && windowId === "window", findInPage, stopFindInPage };
  // Espelha o IpcRouter: um throw síncrono do handler chega ao renderer como rejeição.
  const router = {
    register: (name: string, handler: IpcHandler) =>
      handlers.set(name, (e, payload) => Promise.resolve().then(() => handler(e, payload))),
    assertActive: vi.fn()
  };
  registerBrowserIpc(router as unknown as IpcRouter, browser as unknown as BrowserApplicationApi, windows as unknown as WindowManager, async () => undefined);
  return { handlers, event, findInPage, stopFindInPage };
}

describe("Find in page IPC", () => {
  it("forwards a validated query with the defaults the shell relies on", async () => {
    const h = harness();
    await h.handlers.get("browser:find-in-page")!(h.event, { tabId: "tab", text: "moon" });
    expect(h.findInPage).toHaveBeenCalledExactlyOnceWith({ tabId: "tab", text: "moon", forward: true, matchCase: false, findNext: false });
  });

  it("never searches a tab that belongs to another window", async () => {
    const h = harness();
    await expect(h.handlers.get("browser:find-in-page")!(h.event, { tabId: "outra", text: "moon" })).rejects.toThrow();
    await expect(h.handlers.get("browser:find-stop")!(h.event, { tabId: "outra" })).rejects.toThrow();
    expect(h.findInPage).not.toHaveBeenCalled();
    expect(h.stopFindInPage).not.toHaveBeenCalled();
  });

  it("refuses malformed input before it reaches the page", async () => {
    const h = harness();
    for (const payload of [
      undefined,
      "moon",
      { tabId: "tab" },
      { tabId: "tab", text: "" },
      { tabId: "tab", text: "   " },
      { tabId: "tab", text: "a".repeat(FIND_TEXT_MAX_LENGTH + 1) },
      { tabId: "tab", text: "moon", forward: "sim" }
    ]) {
      await expect(h.handlers.get("browser:find-in-page")!(h.event, payload)).rejects.toThrow(TypeError);
    }
    expect(h.findInPage).not.toHaveBeenCalled();
  });

  it("stops the search and clears the selection unless asked otherwise", async () => {
    const h = harness();
    await h.handlers.get("browser:find-stop")!(h.event, { tabId: "tab" });
    expect(h.stopFindInPage).toHaveBeenCalledExactlyOnceWith({ tabId: "tab", action: "clearSelection" });
    await h.handlers.get("browser:find-stop")!(h.event, { tabId: "tab", action: "keepSelection" });
    expect(h.stopFindInPage).toHaveBeenLastCalledWith({ tabId: "tab", action: "keepSelection" });
  });
});
