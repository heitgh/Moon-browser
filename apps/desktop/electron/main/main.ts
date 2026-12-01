import { PrivacyService } from "../services/privacy-service.js";
import { registerPrivacyIpc } from "../ipc/privacy-ipc.js";
import { DEFAULT_PRIVACY_SETTINGS } from "../../../../packages/ipc/privacy-contract.js";
import { NativeConsent, consentText } from "../security/native-consent.js";
import { ResourcePolicyController } from "../services/resource-policy-controller.js";
import { TabLifecycleService } from "../services/tab-lifecycle-service.js";
import { registerResourcePolicyIpc } from "../ipc/resource-policy-ipc.js";
import { ResourceMonitor } from "../services/resource-monitor.js";
import { registerResourceIpc } from "../ipc/resource-ipc.js";
import { UpdateChecker } from "../services/update-checker.js";
import { parseProfileDataMutation } from "../../../../packages/ipc/profile-data-contract.js";
import { runShutdown } from "./shutdown.js";
import { LocalDiagnostics } from "../services/local-diagnostics.js";
import { installLocalDiagnostics } from "../services/local-diagnostics.js";
import { DEFAULT_FEATURE_FLAGS, featureEnabled } from "../../../../config/feature-flags.js";
import { ElectronNativeExtensionService } from "../services/electron-extension-service.js";
import { registerExtensionIpc } from "../ipc/extension-ipc.js";
import { registerResearchIpc } from "../ipc/research-ipc.js";
import { changeInterfaceZoom, installInterfaceWheel, installZoomShortcuts } from "./interface-zoom.js";
import { NativeUpdater } from "../services/native-updater.js";
import { app, ipcMain, shell, dialog, BrowserWindow } from "electron";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { assertRecoveryDocument } from "../ipc/recovery-ipc-policy.js";
import { trustedWheelWindowId } from "../ipc/ipc-policy.js";
import { denyWebviewAttachment, secureWebPreferences } from "../security/web-preferences.js";
import { clearPrivateSession } from "../security/private-session.js";
import { ElectronBrowserManager } from "../browser/browser-manager.js";
import { registerBrowserIpc } from "../ipc/browser-ipc.js";
import { registerProductIpc } from "../ipc/product-ipc.js";
import { IpcRouter } from "../ipc/ipc-router.js";
import { registerApplicationLifecycle } from "./app-lifecycle.js";
import { installApplicationMenu } from "./application-menu.js";
import { DefaultBrowserService } from "./default-browser.js";
import { externalUrlsFrom, openExternalLinks, type ExternalLinkHost } from "./external-links.js";
import { WindowManager } from "./window-manager.js";
import { ElectronAdblockService } from "../services/adblock-service.js";
import { ElectronDownloadManager } from "../services/download-manager.js";
import { BrowserApplicationService } from "../../application/browser-application-service.js";
import { SessionRequestPipeline } from "../security/session-request-pipeline.js";
import { SitePermissionService } from "../security/site-permission-service.js";
import { LocalProfileManager, ProfileOpenError } from "../services/local-profile-manager.js";
import { ProfileRecoveryService } from "../services/profile-recovery.js";
import { ProfileAccessService } from "../services/profile-access.js";
import { ProfileAccessController, ProfileAccessError } from "../security/profile-access-controller.js";

const primaryInstance = app.requestSingleInstanceLock();
if (!primaryInstance) app.quit();

const windows = new WindowManager();
const consent = new NativeConsent();
const downloads = new ElectronDownloadManager(windows, consent);
const requestPipeline = new SessionRequestPipeline();
const permissions = new Map<string, SitePermissionService>();
const privacy = new PrivacyService(requestPipeline);
const adblock = new ElectronAdblockService(windows, requestPipeline, privacy);
const browser = new ElectronBrowserManager(windows, downloads, adblock, requestPipeline, windowId => permissions.get(windows.profileId(windowId)), privacy);
let resourcePolicy: ResourcePolicyController | undefined;
let accessController: ProfileAccessController | undefined;
const ipc = new IpcRouter(windows, (event, channel) => {
  if (!accessController) throw new Error("Segurança do perfil indisponível.");
  accessController.authorizeShell(event, channel);
});
let profiles: LocalProfileManager | undefined;
let application: BrowserApplicationService | undefined;
let defaultProfileId = "default";
let recoveryWindow: BrowserWindow | undefined;
let recoveryService: ProfileRecoveryService | undefined;
let recoveryTask: Promise<string> | undefined;

function assertRecoveryCaller(event: Electron.IpcMainInvokeEvent): ProfileRecoveryService {
  if (!recoveryService) throw new Error("Recuperação indisponível.");
  assertRecoveryDocument(event, recoveryWindow, app.getAppPath());
  return recoveryService;
}

async function showRecoveryWindow(profileDirectory: string): Promise<void> {
  if (recoveryWindow && !recoveryWindow.isDestroyed()) { recoveryWindow.focus(); return; }
  recoveryService = new ProfileRecoveryService(profileDirectory);
  const appRoot = app.getAppPath();
  const window = new BrowserWindow({
    width: 760, height: 780, minWidth: 520, minHeight: 580,
    title: "Moon Browser — Recuperação de perfil",
    backgroundColor: "#10121a", autoHideMenuBar: true,
    webPreferences: secureWebPreferences({ preload: join(appRoot, "recovery-preload.cjs") })
  });
  denyWebviewAttachment(window.webContents);
  recoveryWindow = window;
  let recoveryBusy = false;
  const runRecovery = async (event: Electron.IpcMainInvokeEvent, operation: (service: ProfileRecoveryService) => Promise<string>): Promise<string> => {
    const service = assertRecoveryCaller(event);
    if (recoveryBusy) throw new Error("Aguarde a recuperação em andamento.");
    recoveryBusy = true;
    const task = operation(service);
    recoveryTask = task;
    try { return await task; }
    finally { recoveryBusy = false; if (recoveryTask === task) recoveryTask = undefined; }
  };
  window.on("close", event => { if (recoveryBusy && !shutdownStarted) event.preventDefault(); });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", event => event.preventDefault());
  window.once("closed", () => {
    if (recoveryWindow === window) { recoveryWindow = undefined; recoveryService = undefined; }
    for (const channel of ["recovery:list", "recovery:export", "recovery:restore", "recovery:fresh"]) ipcMain.removeHandler(channel);
    // Normal browser lifecycle listeners are not installed if profile initialization failed.
    if (!shutdownStarted && windows.list().length === 0) app.quit();
  });

  const confirm = async (message: string): Promise<boolean> =>
    (await dialog.showMessageBox(window, { type: "warning", title: "Confirmar recuperação",
      message, detail: "O perfil original será preservado em uma pasta separada. O Moon será reiniciado.",
      buttons: ["Cancelar", "Confirmar"], defaultId: 0, cancelId: 0 })).response === 1;
  const restart = (): void => { app.relaunch(); setImmediate(() => app.quit()); };
  const prepareRecovery = async (): Promise<void> => {
    // Stop normal writes and close handles before renaming any profile files.
    ipc.dispose();
    await ipc.drain();
    await application?.shutdown();
    await profiles?.close();
    windows.closeAll();
  };
  ipcMain.handle("recovery:list", event => assertRecoveryCaller(event).listBackups());
  ipcMain.handle("recovery:export", event => runRecovery(event, async service => {
    const result = await dialog.showOpenDialog(window, { title: "Escolha uma pasta externa para a cópia", properties: ["openDirectory", "createDirectory"] });
    return result.canceled || !result.filePaths[0] ? "Exportação cancelada." : service.exportEmergency(result.filePaths[0]);
  }));
  ipcMain.handle("recovery:restore", (event, id: unknown) => runRecovery(event, async service => {
    if (typeof id !== "string" || id.length > 200) throw new TypeError("Backup inválido.");
    if (!(await confirm("Restaurar este backup do banco SQLite?"))) return "Restauração cancelada.";
    await prepareRecovery();
    await service.restoreBackup(id);
    restart(); return "Backup restaurado. Reiniciando Moon…";
  }));
  ipcMain.handle("recovery:fresh", event => runRecovery(event, async service => {
    if (!(await confirm("Criar um perfil limpo sem apagar o anterior? Se o registro estiver danificado, uma cópia será preservada e o registro será reconstruído."))) return "Operação cancelada.";
    if (!profiles) throw new Error("Gerenciador de perfis indisponível.");
    await prepareRecovery();
    await service.createFresh(profiles.profilesDirectory);
    restart(); return "Novo perfil criado. Reiniciando Moon…";
  }));
  await window.loadFile(join(appRoot, "recovery.html"));
}


async function ensureProfilePermissions(profileId: string): Promise<void> {
  if (permissions.has(profileId)) return;
  if (!profiles) throw new Error("Profile manager is not ready");
  const service = new SitePermissionService();
  const storage = await profiles.storage(profileId);
  await service.hydrate(storage);
  try { privacy.hydrate(profileId, await storage.loadPrivacySettings()); }
  catch { privacy.hydrate(profileId, DEFAULT_PRIVACY_SETTINGS, "Não foi possível carregar as opções salvas. Confira e salve novamente."); }
  permissions.set(profileId, service);
}

async function createMainWindow(privateMode = false, profileId = defaultProfileId): Promise<void> {
  if (shutdownStarted) return;
  if (!profiles) throw new Error("Profile manager is not ready");
  const localProfile = profiles.require(profileId);
  await accessController?.authorizeStorage(profileId);
  try { await ensureProfilePermissions(profileId); }
  catch (error) {
    if (!(error instanceof ProfileOpenError)) throw error;
    await showRecoveryWindow(error.directory);
    accessController?.closeGate(profileId);
    throw error;
  }
  if (shutdownStarted) return;
  const appRoot = app.getAppPath();
  const id = windows.create({
    title: privateMode ? `Moon Browser — Janela anônima · ${localProfile.name}` : `Moon Browser — ${localProfile.name}`,
    backgroundColor: privateMode ? "#11101a" : "#090a10",
    webPreferences: secureWebPreferences({
      preload: join(appRoot, "preload.cjs"),
      partition: privateMode
        ? `moon-shell-private:${randomUUID()}`
        : localProfile.kind === "guest"
          ? `moon-shell:${profileId}`
          : `persist:moon-shell:${profileId}`
    })
  }, { private: privateMode, guest: localProfile.kind === "guest", profileId });
  const window = windows.require(id);
  installZoomShortcuts(window.webContents, action => browser.zoomActivePage(id, action));
  installInterfaceWheel(window.webContents, window.webContents);

  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", event => {
    if (event.url !== window.webContents.getURL()) event.preventDefault();
  });
  // Nexus Inc. — a native close must not race an asynchronous session flush.
  let closing = false;
  window.on("close", event => {
    if (shutdownStarted || application?.shuttingDown) return;
    event.preventDefault();
    if (closing) return;
    closing = true;
    void application?.closeWindow(id).then(async () => {
      if (privateMode || localProfile.kind === "guest") await clearPrivateSession(window.webContents.session);
      if (!window.isDestroyed()) window.destroy();
    }).catch(error => {
      closing = false;
      console.error("Window profile flush failed", error);
      if (!window.isDestroyed()) void dialog.showMessageBox(window, {
        type: "error", title: "Não foi possível salvar a sessão",
        message: "A janela foi mantida aberta para evitar perda de dados.",
        detail: "Tente fechar novamente após verificar o espaço em disco e as permissões.",
        buttons: ["Entendi"]
      });
    });
  });
  window.once("closed", () => {
    if (localProfile.kind === "guest" && !windows.hasProfileWindows(profileId)) {
      permissions.delete(profileId);
      privacy.forget(profileId);
      void profiles?.releaseGuest(profileId).catch(error => console.error("Guest profile cleanup failed", error));
    }
  });
  if (privateMode) await application?.createTab(id, { active: true, private: true, sessionId: id });
  else await application?.restoreWindow(id);
  await window.loadFile(join(appRoot, "index.html"));
  accessController?.closeGate(profileId);
}

app.whenReady().then(async () => {
  if (!primaryInstance) return;
  installLocalDiagnostics(app);
  const offlineTest = process.env.NODE_ENV === "test" && process.env.MOON_TEST_OFFLINE === "1";
  const updates = new UpdateChecker(app.getVersion());
  ipc.register("updates:check", event => { updateWindow(event); return offlineTest ? null : updates.check(); });
  const releaseSecurityPath = join(app.getAppPath(), "dist/types/security");
  const publicKeyPath = join(releaseSecurityPath, "moon-update-public.pem");
  const nativeUpdates = new NativeUpdater({ packaged: app.isPackaged, platform: process.platform, portable: Boolean(process.env.PORTABLE_EXECUTABLE_DIR), appImage: Boolean(process.env.APPIMAGE), signedWindowsRelease: existsSync(join(releaseSecurityPath, "moon-signed-windows-release")), linuxUpdatePublicKey: existsSync(publicKeyPath) ? readFileSync(publicKeyPath, "utf8") : undefined, moon: app.getVersion(), chromium: process.versions.chrome, electron: process.versions.electron }, state => {
    for (const window of windows.list()) {
      const id = windows.idForWebContents(window.webContents);
      if (id && !windows.isPrivate(id) && !windows.isGuest(id)) window.webContents.send("updates:state", state);
    }
  });
  const updateWindow = (event: Electron.IpcMainInvokeEvent): string => {
    const id = windows.idForWebContents(event.sender);
    if (!id || windows.isPrivate(id) || windows.isGuest(id)) throw new Error("Atualize em uma janela normal do Moon.");
    return id;
  };
  ipc.register("updates:status", event => { updateWindow(event); return nativeUpdates.state; });
  ipc.register("updates:download", async event => {
    updateWindow(event);
    if (!updates.available) throw new Error("No checked update is available");
    if (nativeUpdates.state.supported) await nativeUpdates.download(updates.available);
    else await shell.openExternal(updates.available.url);
  });
  ipc.register("updates:open-page", async event => {
    if (!windows.idForWebContents(event.sender)) throw new Error("Janela do Moon indisponível.");
    await shell.openExternal(updates.available?.url ?? "https://github.com/heitgh/Moon-browser/releases");
  });
  ipc.register("updates:install", async event => {
    const id = updateWindow(event);
    if (nativeUpdates.state.phase !== "downloaded") throw new Error("Nenhuma atualização pronta.");
    const assertContext = () => ipc.assertActive(event, "updates:install");
    const accepted = await consent.confirm(windows.require(id), windows.profileId(id), {
      title: "Atualizar Moon e Chromium", message: "Salvou seu trabalho?",
      detail: "O Moon será fechado para abrir o instalador oficial. O Chromium é atualizado junto do aplicativo.",
      accept: "Instalar e reiniciar"
    }, assertContext);
    if (accepted) {
      // Refuse to install if any persistent SQLite profile cannot be backed up.
      // This is deliberately not described as a copy of Chromium cookie stores.
      await application?.flushAll();
      for (const profile of profiles?.list() ?? []) {
        if (profile.kind !== "persistent") continue;
        await (await profiles!.storage(profile.id)).createUpdateBackup();
      }
      assertContext();
      nativeUpdates.install();
    }
  });
  const testProfileDirectory = process.env.NODE_ENV === "test" ? process.env.MOON_TEST_PROFILE_DIR : undefined;
  const defaultDirectory = testProfileDirectory ?? join(app.getPath("userData"), "profile");
  const profilesDirectory = testProfileDirectory ? join(testProfileDirectory, "profiles") : join(app.getPath("userData"), "profiles");
  accessController = new ProfileAccessController(new ProfileAccessService(join(app.getPath("userData"), "profile-access")), windows, () => application, id => createMainWindow(false, id));
  accessController.register(ipc);
  const resourceMonitor = new ResourceMonitor(() => app.getAppMetrics(), () => browser.resourceTabMappings());
  registerResourceIpc(ipc, windows, resourceMonitor);
  profiles = new LocalProfileManager(profilesDirectory, defaultDirectory, id => accessController!.authorizeStorage(id));
  try { defaultProfileId = (await profiles.initialize()).id; }
  catch (error) {
    if (error instanceof ProfileAccessError) {
      if (!shutdownStarted) await dialog.showMessageBox({type: "error", title: "Acesso ao perfil", message: error.message});
      app.quit(); return;
    }
    // A corrupt registry is inspected before any database is opened. Emergency
    // export can include every profile, so all existing protection must pass.
    if (!(error instanceof ProfileOpenError)) {
      try { await accessController.authorizeRecovery(); }
      catch (accessError) {
        if (!shutdownStarted) await dialog.showMessageBox({type: "error", title: "Acesso à recuperação", message: accessError instanceof Error ? accessError.message : "Acesso negado."});
        app.quit(); return;
      }
    }
    console.error("Moon profile open failed; starting isolated recovery", error);
    await profiles.close();
    // A broken registry can hide several profiles. Emergency export must retain
    // the whole application directory, not only the registry subdirectory.
    await showRecoveryWindow(error instanceof ProfileOpenError ? error.directory : testProfileDirectory ?? app.getPath("userData"));
    accessController.closeGates();
    return;
  }
  application = new BrowserApplicationService(browser, async windowId => profiles!.openedStorage(windows.profileId(windowId)));
  accessController.service.onLock(profileId => consent.cancelProfile(profileId));
  resourcePolicy = new ResourcePolicyController(new TabLifecycleService(browser, application), resourceMonitor, windows, profiles, accessController.service);
  registerResourcePolicyIpc(ipc, windows, resourcePolicy);
  // Perfil da janela de origem, nunca o padrão: abrir o perfil padrão a partir
  // de uma janela de convidado ou de outro perfil vazaria o isolamento.
  const profileOf = (window: Electron.BrowserWindow): string => {
    const id = windows.idForWebContents(window.webContents);
    return id ? windows.profileId(id) : defaultProfileId;
  };
  installApplicationMenu({
    onNewWindow: window => { void createMainWindow(false, profileOf(window)); },
    onNewPrivateWindow: window => { void createMainWindow(true, profileOf(window)); },
    onPageZoom: (window, action) => {
      const id = windows.idForWebContents(window.webContents); if (id) browser.zoomActivePage(id, action);
    },
    onReloadPage: (window, bypassCache) => {
      const id = windows.idForWebContents(window.webContents); if (id) void browser.reloadActivePage(id, bypassCache);
    },
    onResources: window => {
      const id = windows.idForWebContents(window.webContents);
      if (!id || accessController!.service.status(windows.profileId(id)).locked) return;
      window.webContents.send("resources:open");
    }
  });
  ipcMain.on("browser:ui-wheel", (event, direction: unknown) => {
    if (direction !== "in" && direction !== "out") return;
    const id = trustedWheelWindowId(event, windows, app.getAppPath(), contents => browser.windowIdForContents(contents));
    const window = id ? windows.get(id) : undefined;
    if (window) setImmediate(() => changeInterfaceZoom(window.webContents, direction));
  });
  registerBrowserIpc(ipc, application, windows, profileId => createMainWindow(true, profileId));
  ipc.register("workspace:delete", async (event, payload: unknown) => {
    const mutation = parseProfileDataMutation(payload);
    if (mutation.type !== "workspace:delete") throw new TypeError("Invalid workspace command");
    const source = windows.idForWebContents(event.sender)!;
    if (windows.isPrivate(source) || windows.isGuest(source)) throw new Error("Use a normal window to delete areas");
    const profileId = windows.profileId(source);
    const storage = await profiles!.storage(profileId);
    const areas = (await storage.loadProfileData()).workspaces;
    if (!areas.some(area => area.id === mutation.id) || !areas.some(area => area.id !== mutation.id && !area.archived)) throw new Error("Keep at least one active workspace");
    if (!mutation.tabs || (mutation.tabs === "move" && !areas.some(area => area.id === mutation.targetId && area.id !== mutation.id && !area.archived))) throw new Error("Choose how to handle the tabs and an active destination");
    if (application!.deletingAreas.has(mutation.id)) throw new Error("Workspace deletion in progress");
    const assertContext = () => ipc.assertActive(event, "workspace:delete");
    const area = areas.find(item => item.id === mutation.id)!;
    const accepted = await consent.confirm(windows.require(source), profileId, {
      title: "Excluir área",
      message: `Excluir a área “${consentText(area.name, 100)}”?`,
      detail: mutation.tabs === "move" ? "As abas serão movidas. Cookies e dados dos sites serão mantidos." :
        "As abas serão fechadas. Salve o que estiver preenchendo antes de continuar.",
      accept: "Excluir área"
    }, assertContext);
    if (!accepted) throw new Error("Exclusão cancelada.");
    const currentAreas = (await storage.loadProfileData()).workspaces;
    assertContext();
    if (application!.deletingAreas.has(mutation.id) || !currentAreas.some(item => item.id === area.id && item.name === area.name) ||
        !currentAreas.some(item => item.id !== area.id && !item.archived) ||
        (mutation.tabs === "move" && !currentAreas.some(item => item.id === mutation.targetId && !item.archived))) {
      throw new Error("A área ou o destino mudou após a revisão.");
    }
    application!.deletingAreas.add(mutation.id);
    try {
    for (const window of windows.list()) {
      const id = windows.idForWebContents(window.webContents)!;
      if (windows.profileId(id) === profileId) window.webContents.send("workspace:deleting", { source: mutation.id, target: mutation.targetId ?? areas.find(area => area.id !== mutation.id && !area.archived)!.id });
    }
    for (const window of windows.list()) {
      const id = windows.idForWebContents(window.webContents)!;
      if (windows.profileId(id) !== profileId) continue;
      if (mutation.tabs === "move") browser.moveWorkspaceTabs(id, mutation.id, mutation.targetId!);
      else for (const tab of await application!.getTabs(id)) if (tab.workspaceId === mutation.id) await application!.closeTab(tab.id);
      await application!.flushWindow(id);
    }
    await storage.applyProfileMutation(mutation);
    } finally {
    application!.deletingAreas.delete(mutation.id);
    for (const window of windows.list()) {
      const id = windows.idForWebContents(window.webContents)!;
      if (windows.profileId(id) === profileId) window.webContents.send("workspace:changed");
    }
    }
  });
  registerProductIpc(ipc, downloads, profiles, windows, app.getPath("home"), app.getVersion(), profileId => createMainWindow(false, profileId), consent, new DefaultBrowserService({
    packaged: app.isPackaged,
    portable: Boolean(process.env.PORTABLE_EXECUTABLE_DIR),
    appImage: Boolean(process.env.APPIMAGE),
    platform: process.platform,
    isDefaultProtocolClient: protocol => app.isDefaultProtocolClient(protocol),
    setAsDefaultProtocolClient: protocol => app.setAsDefaultProtocolClient(protocol),
    openExternal: url => shell.openExternal(url)
  }));
  registerPrivacyIpc(ipc, windows, profiles, privacy, adblock, consent, browser);
  if (featureEnabled(DEFAULT_FEATURE_FLAGS, "research")) registerResearchIpc(ipc, windows, browser, application, profiles, consent);
  if (featureEnabled(DEFAULT_FEATURE_FLAGS, "extensions")) {
    const extensions = new ElectronNativeExtensionService(app.getPath("userData"));
    registerExtensionIpc(ipc, extensions);
    void extensions.restoreEnabled();
  }
  registerApplicationLifecycle(windows, createMainWindow);
  await createMainWindow();
  // Arranque a frio por um link: com o Moon fechado, o endereço clicado chega
  // na linha de comando desta primeira instância. Sem isto, só a abertura a
  // partir de um Moon já rodando funcionaria.
  void openExternalLinks(externalLinkHost(), externalUrlsFrom(process.argv.slice(1)));
  if (!offlineTest) void adblock.initialize();
}).catch(error => {
  // Closing during loadFile aborts navigation; it is not a startup failure.
  if (shutdownStarted) return;
  console.error("Moon failed to start", error);
  app.exit(1);
});

let shutdownStarted = false;
let shutdownComplete = false;
app.on("before-quit", event => {
  if (shutdownComplete) return;
  event.preventDefault();
  if (shutdownStarted) return;
  shutdownStarted = true;
  consent.stop();
  resourcePolicy?.stop();
  browser.prepareForShutdown();
  accessController?.closeGates();
  ipc.dispose();
  const diagnostics = new LocalDiagnostics(join(app.getPath("userData"), "diagnostics"), process.env.MOON_LOCAL_DIAGNOSTICS === "1");
  void runShutdown([
    { name: "drain-resources", run: async () => { await resourcePolicy?.drain(); } },
    { name: "drain-profile-locks", run: async () => { await accessController?.drain(); } },
    { name: "drain-recovery", run: async () => { await recoveryTask?.catch(() => undefined); } },
    { name: "drain-ipc", run: () => ipc.drain() },
    { name: "flush-and-destroy-tabs", run: async () => { await application?.shutdown(); } },
    { name: "close-profiles", run: async () => { await profiles?.close(); } }
  ], {
    timeoutMs: 5_000,
    timedOut: stage => {
      console.error("Moon shutdown deadline exceeded", stage);
      void diagnostics.record("shutdown-timeout", { stage });
      app.exit(1);
    },
    failed: stage => { console.error("Moon shutdown step failed", stage); void diagnostics.record("shutdown-failed", { stage }); app.exit(1); }
  }).then(completed => {
    if (!completed) return;
    shutdownComplete = true;
    app.quit();
  });
});

// Um segundo lançamento ou link externo pode focar um portão, nunca contorná-lo.
// Sem portão, o link ABRE: é o que faz "ser o navegador padrão" valer algo. As
// regras de esquema, portão e tipo de janela vivem em external-links.ts.
const externalLinkHost = (): ExternalLinkHost => ({
  focusGate: () => accessController?.focusGate() ?? false,
  targetWindow: () => {
    for (const window of windows.list()) {
      const id = windows.idForWebContents(window.webContents);
      if (!id || windows.isPrivate(id) || windows.isGuest(id)) continue;
      if (accessController?.service.status(windows.profileId(id)).locked) continue;
      return id;
    }
    return undefined;
  },
  openInTab: async (windowId, url) => { await browser.createTab(windowId, { url }); },
  focus: windowId => { windows.get(windowId)?.focus(); }
});
app.on("second-instance", (_event, argv) => { void openExternalLinks(externalLinkHost(), externalUrlsFrom(argv)); });
app.on("open-url", (event, url) => {
  event.preventDefault();
  const parsed = externalUrlsFrom([url]);
  void openExternalLinks(externalLinkHost(), parsed);
});
