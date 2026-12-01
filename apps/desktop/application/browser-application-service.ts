import { CommandManager } from "../../../packages/core/commands/command-manager.js";
import type { FindInPageRequest, FindStopRequest } from "../../../packages/ipc/find-in-page-contract.js";
import { MoonEventBus } from "../../../packages/core/events/event-bus.js";
import { SessionManager } from "../../../packages/core/sessions/session-manager.js";
import { MoonStateStore } from "../../../packages/core/state/state-store.js";
import { TabManager } from "../../../packages/core/tabs/tab-manager.js";
import { WorkspaceManager } from "../../../packages/core/workspaces/workspace-manager.js";
import type { BrowserTab, BrowserTabOptions } from "../../../packages/platform/interfaces/browser-platform.js";
import { ElectronBrowserPlatform } from "../adapters/electron-browser.js";
import type { BrowserTabUpdate, ElectronBrowserManager } from "../electron/browser/browser-manager.js";
import type { ProfileStorage } from "../electron/services/profile-storage.js";
import type { SitePermissionRecord } from "../../../packages/ipc/site-permission-contract.js";

export class BrowserApplicationService {
  readonly eventBus = new MoonEventBus();
  readonly stateStore = new MoonStateStore(undefined, this.eventBus);
  readonly tabs: TabManager;
  readonly workspaces = new WorkspaceManager(this.eventBus, this.stateStore);
  readonly sessions = new SessionManager(this.eventBus, this.stateStore);
  readonly commands = new CommandManager();
  readonly #browserPlatform: ElectronBrowserPlatform;
  readonly #unsubscribe: () => void;
  readonly #persistenceTimers = new Map<string, NodeJS.Timeout>();
  readonly #restoringWindows = new Set<string>();
  // Nexus Inc. — serialize writes per SQLite profile, not per window.
  readonly #profileWrites = new WeakMap<ProfileStorage, Promise<void>>();
  readonly #sessionSnapshots = new WeakMap<ProfileStorage, Map<string, readonly BrowserTab[]>>();
  readonly #pendingFlushes = new Set<Promise<void>>();
  readonly #pendingTabUpdates = new Set<Promise<void>>();
  readonly #normalWindowIds = new Set<string>();
  #shuttingDown = false;
  readonly deletingAreas = new Set<string>();

  constructor(
    readonly browser: ElectronBrowserManager,
    profile: ProfileStorage | ((windowId: string) => Promise<ProfileStorage>)
  ) {
    this.#profileForWindow = typeof profile === "function" ? profile : async () => profile;
    this.#browserPlatform = new ElectronBrowserPlatform(browser);
    this.tabs = new TabManager(this.#browserPlatform, this.eventBus, this.stateStore);
    this.#unsubscribe = browser.onTabUpdated((windowId, update) => {
      const pending = this.#handleTabUpdate(windowId, update);
      this.#pendingTabUpdates.add(pending);
      void pending.then(() => this.#pendingTabUpdates.delete(pending), () => this.#pendingTabUpdates.delete(pending));
      return pending;
    });
  }

  readonly #profileForWindow: (windowId: string) => Promise<ProfileStorage>;

  get shuttingDown(): boolean { return this.#shuttingDown; }

  async restoreWindow(windowId: string): Promise<number> {
    this.#normalWindowIds.add(windowId);
    const profile = await this.#profileForWindow(windowId);
    const savedTabs = await profile.loadBrowserSession();
    const liveWindowIds = new Set(this.browser.windowIds());
    let hasLiveProfileWindow = false;
    for (const id of this.browser.windowIds()) {
      if (id !== windowId && await this.#profileForWindow(id) === profile && (await this.browser.getTabs(id)).some(tab => !tab.private)) hasLiveProfileWindow = true;
    }
    // A reopened profile takes ownership of the saved session. Retaining the
    // closed window's snapshot here would resurrect tabs closed after reopening.
    if (!hasLiveProfileWindow) this.#sessionSnapshots.delete(profile);
    let restored = 0;
    let activeTabId: string | undefined;
    this.#restoringWindows.add(windowId);
    try {
      for (const saved of savedTabs) {
        try {
          await this.tabs.create({ id: saved.id, windowId, url: saved.url, active: false, private: false, workspaceId: saved.workspaceId, partitionWorkspaceId: saved.partitionWorkspaceId, sessionId: saved.sessionId });
          for (const [oldId, snapshot] of this.#sessionSnapshots.get(profile) ?? []) {
            if (!liveWindowIds.has(oldId)) this.#sessionSnapshots.get(profile)!.set(oldId, snapshot.filter(tab => tab.id !== saved.id));
          }
          restored += 1;
          if (saved.active) activeTabId = saved.id;
        } catch (error) {
          console.error(`Failed to restore tab ${saved.id}`, error);
        }
      }
      const fallback = this.tabs.list(windowId).at(-1)?.id;
      if (activeTabId ?? fallback) await this.tabs.activate(activeTabId ?? fallback!);
    } finally {
      this.#restoringWindows.delete(windowId);
    }
    return restored;
  }

  async createTab(windowId: string, options: BrowserTabOptions = {}): Promise<BrowserTab> {
    if (this.deletingAreas.has(options.workspaceId ?? "")) throw new Error("Workspace deletion in progress");
    const model = await this.tabs.create({ id: options.id, windowId, url: options.url, active: options.active, private: options.private, workspaceId: options.workspaceId, partitionWorkspaceId: options.partitionWorkspaceId, sessionId: options.sessionId });
    if (!model.private) this.#normalWindowIds.add(windowId);
    const tab = await this.browser.getTab(model.id);
    if (!tab) throw new Error(`Created tab is unavailable: ${model.id}`);
    return tab;
  }

  async getTabs(windowId: string): Promise<readonly BrowserTab[]> { return this.browser.getTabs(windowId); }
  async closeTab(tabId: string): Promise<void> { const model = this.tabs.require(tabId).model; await this.tabs.close(tabId); if (!model.private) this.#schedulePersistence(model.windowId); }
  async activateTab(tabId: string): Promise<void> { await this.tabs.activate(tabId); }
  showHome(tabId: string): Promise<void> { return this.browser.showHome(tabId); }
  showInternalPage(tabId: string, url: string): Promise<void> { return this.browser.showInternalPage(tabId, url); }
  navigate(tabId: string, url: string): Promise<void> { return this.browser.navigate(tabId, url); }
  goBack(tabId: string): Promise<void> { return this.browser.goBack(tabId); }
  goForward(tabId: string): Promise<void> { return this.browser.goForward(tabId); }
  reload(tabId: string, bypassCache?: boolean): Promise<void> { return this.browser.reload(tabId, bypassCache); }
  printTab(tabId: string): Promise<boolean> { return this.browser.printTab(tabId); }
  stopLoading(tabId: string): Promise<void> { return this.browser.stopLoading(tabId); }
  setBounds(windowId: string, bounds: Electron.Rectangle): void { this.browser.setBounds(windowId, bounds); }
  setContentVisible(windowId: string, visible: boolean): void { this.browser.setContentVisible(windowId, visible); }
  setSearchTemplate(windowId: string, template: string): void { this.browser.setSearchTemplate(windowId, template); }
  ownsTab(tabId: string, windowId: string): boolean { return this.browser.ownsTab(tabId, windowId); }
  findInPage(request: FindInPageRequest): void { this.browser.findInPage(request); }
  stopFindInPage(request: FindStopRequest): void { this.browser.stopFindInPage(request); }
  respondToPermission(windowId: string, requestId: string, granted: boolean): Promise<void> { return this.browser.respondToPermission(windowId, requestId, granted); }
  listPermissions(windowId: string): readonly SitePermissionRecord[] { return this.browser.listPermissions(windowId); }
  clearPermission(windowId: string, origin: string, permission: string): Promise<void> { return this.browser.clearPermission(windowId, origin, permission); }

  async flushWindow(windowId: string): Promise<void> {
    const pending = this.#flushWindow(windowId);
    this.#pendingFlushes.add(pending);
    try { await pending; }
    finally { this.#pendingFlushes.delete(pending); }
  }

  async #flushWindow(windowId: string): Promise<void> {
    const timer = this.#persistenceTimers.get(windowId);
    if (timer) clearTimeout(timer);
    this.#persistenceTimers.delete(windowId);

    const profile = await this.#profileForWindow(windowId);
    const snapshots = this.#sessionSnapshots.get(profile) ?? new Map<string, readonly BrowserTab[]>();
    this.#sessionSnapshots.set(profile, snapshots);

    // Capture all live windows for this profile. Closed windows retain their
    // last captured tabs until application exit, so the last close cannot
    // overwrite a multi-window session with only its own tabs.
    for (const id of new Set([...this.browser.windowIds(), windowId])) {
      if ((await this.#profileForWindow(id)) !== profile) continue;
      const tabs = await this.browser.getTabs(id);
      if (!tabs.length && !this.#normalWindowIds.has(id) && !snapshots.has(id)) continue;
      if (tabs.length > 0 && tabs.every(tab => tab.private)) continue;
      snapshots.set(id, tabs.filter(tab => !tab.private));
    }
    if (!snapshots.size) return;
    const combined = [...new Map([...snapshots.values()].flat().map(tab => [tab.id, tab])).values()];
    const previous = this.#profileWrites.get(profile) ?? Promise.resolve();
    const write = previous.catch(() => undefined).then(() => profile.saveBrowserSession(combined));
    this.#profileWrites.set(profile, write);
    await write;
  }

  async closeWindow(windowId: string): Promise<void> {
    await this.flushWindow(windowId);
    await this.browser.closeTabsForWindow(windowId);
    await this.tabs.forgetWindow(windowId);
  }

  async flushAll(): Promise<void> {
    await Promise.all([...this.#pendingFlushes]);
    for (const windowId of this.browser.windowIds()) await this.flushWindow(windowId);
    await Promise.all([...this.#pendingFlushes]);
  }

  async shutdown(): Promise<void> {
    if (this.#shuttingDown) return;
    this.#shuttingDown = true;
    this.#unsubscribe();
    await Promise.all([...this.#pendingTabUpdates]);
    for (const timer of this.#persistenceTimers.values()) clearTimeout(timer);
    this.#persistenceTimers.clear();
    await this.flushAll();
    await this.browser.destroy();
  }

  async #handleTabUpdate(windowId: string, update: BrowserTabUpdate): Promise<void> {
    await this.tabs.reconcile(windowId, update.tab, update.navigation);
    if (update.historyEntry && !update.tab.private) await (await this.#profileForWindow(windowId)).recordHistoryEntry(update.historyEntry);
    if (!update.tab.private && !this.#restoringWindows.has(windowId)) this.#schedulePersistence(windowId);
  }

  #schedulePersistence(windowId: string): void {
    if (this.#shuttingDown) return;
    const existing = this.#persistenceTimers.get(windowId);
    if (existing) clearTimeout(existing);
    this.#persistenceTimers.set(windowId, setTimeout(() => {
      this.#persistenceTimers.delete(windowId);
      void this.flushWindow(windowId).catch(error => console.error("Session persistence failed", error));
    }, 250));
  }
}

export interface BrowserApplicationApi {
  createTab(windowId: string, options?: BrowserTabOptions): Promise<BrowserTab>;
  getTabs(windowId: string): Promise<readonly BrowserTab[]>;
  closeTab(tabId: string): Promise<void>;
  activateTab(tabId: string): Promise<void>;
  showHome(tabId: string): Promise<void>;
  showInternalPage(tabId: string, url: string): Promise<void>;
  navigate(tabId: string, url: string): Promise<void>;
  goBack(tabId: string): Promise<void>;
  goForward(tabId: string): Promise<void>;
  reload(tabId: string, bypassCache?: boolean): Promise<void>;
  printTab(tabId: string): Promise<boolean>;
  stopLoading(tabId: string): Promise<void>;
  setBounds(windowId: string, bounds: Electron.Rectangle): void;
  setContentVisible(windowId: string, visible: boolean): void;
  setSearchTemplate(windowId: string, template: string): void;
  ownsTab(tabId: string, windowId: string): boolean;
  findInPage(request: FindInPageRequest): void;
  stopFindInPage(request: FindStopRequest): void;
  respondToPermission(windowId: string, requestId: string, granted: boolean): Promise<void>;
  listPermissions(windowId: string): readonly SitePermissionRecord[];
  clearPermission(windowId: string, origin: string, permission: string): Promise<void>;
  closeWindow(windowId: string): Promise<void>;
}
