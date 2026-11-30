import { consentText, type NativeConsent } from "../security/native-consent.js";
import type { ElectronDownloadManager } from "../services/download-manager.js";
import type { IpcRouter } from "./ipc-router.js";
import { dialog } from "electron";
import { readFile, stat, writeFile } from "node:fs/promises";
import { basename, extname } from "node:path";
import { randomUUID } from "node:crypto";
import { fetchPublicImage } from "../security/public-image-download.js";
import { parseMoonProfileBackup } from "../../../../packages/storage/backup/profile-backup.js";
import { createDefaultCustomization, parseCustomizationImport } from "../../../../ui/customization/customization-schema.js";
import { parseMoonHome, serializeMoonHome } from "../../../../ui/customization/moon-home-contract.js";
import type { ProfileStorage } from "../services/profile-storage.js";
import { MoonThemeService } from "../services/moon-theme-service.js";
import { parseProfileDataMutation } from "../../../../packages/ipc/profile-data-contract.js";
import type { WindowManager } from "../main/window-manager.js";
import { BrowserProfileImportService } from "../services/browser-profile-import-service.js";
import { parseImportSelection } from "../../../../packages/ipc/browser-import-contract.js";
import { parseWallpaperLibraryUpdate } from "../../../../packages/ipc/wallpaper-library-contract.js";
import { parseCreateLocalProfile, parseDeleteLocalProfile, parseLocalProfileId, parseUpdateLocalProfile } from "../../../../packages/ipc/local-profile-contract.js";
import type { LocalProfileManager } from "../services/local-profile-manager.js";
import type { DefaultBrowserService } from "../main/default-browser.js";
import { WallpaperLibraryService } from "../services/wallpaper-library-service.js";

interface IdPayload { readonly id: string; }

export function registerProductIpc(
  router: IpcRouter,
  downloads: ElectronDownloadManager,
  profiles: LocalProfileManager,
  windows: WindowManager,
  homeDirectory: string,
  moonVersion: string,
  openProfileWindow: (profileId: string) => Promise<void>,
  consent: NativeConsent,
  defaultBrowser: DefaultBrowserService
): void {
  const themeServices = new Map<string, MoonThemeService>();
  const importerServices = new Map<string, BrowserProfileImportService>();
  const wallpaperServices = new Map<string, WallpaperLibraryService>();
  const idFrom = (payload: IdPayload): string => {
    if (!payload || typeof payload.id !== "string" || payload.id.length > 100) {
      throw new TypeError("A valid ID is required");
    }
    return payload.id;
  };
  const assertNormalWindow = (event: Electron.IpcMainInvokeEvent): void => {
    const windowId = windows.idForWebContents(event.sender);
    if (!windowId || windows.isPrivate(windowId)) throw new Error("Esta operação não está disponível em janelas privadas");
  };
  const profileIdFor = (event: Electron.IpcMainInvokeEvent): string => {
    const windowId = windows.idForWebContents(event.sender);
    if (!windowId) throw new Error("Browser window is not registered");
    return windows.profileId(windowId);
  };
  const profileFor = async (event: Electron.IpcMainInvokeEvent): Promise<ProfileStorage> => profiles.storage(profileIdFor(event));
  const themesFor = async (event: Electron.IpcMainInvokeEvent): Promise<MoonThemeService> => {
    const profileId = profileIdFor(event); const existing = themeServices.get(profileId); if (existing) return existing;
    const service = new MoonThemeService(await profiles.storage(profileId), moonVersion); themeServices.set(profileId, service); return service;
  };
  const importerFor = async (event: Electron.IpcMainInvokeEvent): Promise<BrowserProfileImportService> => {
    const profileId = profileIdFor(event); const existing = importerServices.get(profileId); if (existing) return existing;
    const service = new BrowserProfileImportService(homeDirectory, await profiles.storage(profileId)); importerServices.set(profileId, service); return service;
  };
  const wallpapersFor = async (event: Electron.IpcMainInvokeEvent): Promise<WallpaperLibraryService> => {
    const profileId = profileIdFor(event); const existing = wallpaperServices.get(profileId); if (existing) return existing;
    const service = new WallpaperLibraryService(await profiles.storage(profileId)); wallpaperServices.set(profileId, service); return service;
  };
  const boundedCustomization = (value: unknown): unknown => {
    let serialized: string;
    try { serialized = JSON.stringify(value); }
    catch { throw new TypeError("Invalid customization payload"); }
    if (serialized.length > 2_000_000) throw new TypeError("Customization payload exceeds 2 MB");
    return value;
  };

  router.register("download:list", event => downloads.list(downloads.scopeForWindow(windows.idForWebContents(event.sender)!)));
  router.register("download:pause", (event, payload: IdPayload) => downloads.pause(idFrom(payload), downloads.scopeForWindow(windows.idForWebContents(event.sender)!)));
  router.register("download:resume", (event, payload: IdPayload) => downloads.resume(idFrom(payload), downloads.scopeForWindow(windows.idForWebContents(event.sender)!)));
  router.register("download:cancel", (event, payload: IdPayload) => downloads.cancel(idFrom(payload), downloads.scopeForWindow(windows.idForWebContents(event.sender)!)));
  router.register("download:open", (event, payload: IdPayload) => downloads.open(idFrom(payload), windows.idForWebContents(event.sender)!, () => router.assertActive(event, "download:open")));
  router.register("download:show-in-folder", (event, payload: IdPayload) => downloads.showInFolder(idFrom(payload), downloads.scopeForWindow(windows.idForWebContents(event.sender)!)));
  router.register("download:clear-finished", event => downloads.clearFinished(downloads.scopeForWindow(windows.idForWebContents(event.sender)!)));

  router.register("product:export-data", async (_event, payload?: { readonly content?: string }) => {
    if (!payload || typeof payload.content !== "string" || payload.content.length > 5_000_000) {
      throw new TypeError("Invalid export content");
    }
    const canonicalContent = JSON.stringify(parseMoonProfileBackup(payload.content), null, 2);
    const result = await dialog.showSaveDialog({
      title: "Exportar dados do Moon",
      defaultPath: `moon-backup-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: "Moon backup", extensions: ["json"] }]
    });
    if (result.canceled || !result.filePath) return false;
    await writeFile(result.filePath, canonicalContent, { encoding: "utf8", mode: 0o600 });
    return true;
  });
  router.register("product:import-data", async () => {
    const result = await dialog.showOpenDialog({
      title: "Importar dados do Moon",
      properties: ["openFile"],
      filters: [{ name: "Moon backup", extensions: ["json"] }]
    });
    const path = result.filePaths[0];
    if (result.canceled || !path) return null;
    const content = await readFile(path, "utf8");
    return JSON.stringify(parseMoonProfileBackup(content));
  });
  router.register("product:export-customization", async (_event, payload?: { readonly content?: string }) => {
    if (!payload || typeof payload.content !== "string" || payload.content.length > 2_000_000) throw new TypeError("Invalid customization export");
    parseCustomizationImport(payload.content, createDefaultCustomization());
    const canonicalContent = JSON.stringify(JSON.parse(payload.content) as unknown, null, 2);
    const result = await dialog.showSaveDialog({ title: "Exportar personalização do Moon", defaultPath: `moon-personalizacao-${new Date().toISOString().slice(0, 10)}.json`, filters: [{ name: "Moon Customization", extensions: ["json"] }] });
    if (result.canceled || !result.filePath) return false;
    await writeFile(result.filePath, canonicalContent, { encoding: "utf8", mode: 0o600 }); return true;
  });
  router.register("product:import-customization", async () => {
    const result = await dialog.showOpenDialog({ title: "Importar personalização do Moon", properties: ["openFile"], filters: [{ name: "Moon Customization", extensions: ["json"] }] });
    const path = result.filePaths[0]; if (result.canceled || !path) return null;
    const content = await readFile(path, "utf8"); parseCustomizationImport(content, createDefaultCustomization()); return content;
  });
  router.register("product:export-moon-home", async (_event, payload?: { readonly content?: string }) => {
    if (!payload || typeof payload.content !== "string" || payload.content.length > 512_000) throw new TypeError("Invalid .moonhome export");
    const canonicalContent = serializeMoonHome(parseMoonHome(payload.content));
    const result = await dialog.showSaveDialog({ title: "Exportar Home do Moon", defaultPath: `moon-home-${new Date().toISOString().slice(0, 10)}.moonhome`, filters: [{ name: "Moon Home", extensions: ["moonhome"] }] });
    if (result.canceled || !result.filePath) return false;
    await writeFile(result.filePath, canonicalContent, { encoding: "utf8", mode: 0o600 }); return true;
  });
  router.register("product:import-moon-home", async () => {
    const result = await dialog.showOpenDialog({ title: "Importar Home do Moon", properties: ["openFile"], filters: [{ name: "Moon Home", extensions: ["moonhome"] }] });
    const path = result.filePaths[0]; if (result.canceled || !path) return null;
    const content = await readFile(path, "utf8"); return serializeMoonHome(parseMoonHome(content));
  });
  router.register("product:export-settings-diagnostic", async (_event, payload?: { readonly content?: string }) => {
    if (!payload || typeof payload.content !== "string" || payload.content.length > 100_000) throw new TypeError("Invalid settings diagnostic");
    const parsed = JSON.parse(payload.content) as { readonly format?: unknown }; if (parsed.format !== "moon-settings-diagnostic") throw new TypeError("Invalid settings diagnostic format");
    const result = await dialog.showSaveDialog({ title: "Exportar diagnóstico das configurações", defaultPath: `moon-settings-diagnostic-${new Date().toISOString().slice(0, 10)}.json`, filters: [{ name: "Moon Settings Diagnostic", extensions: ["json"] }] });
    if (result.canceled || !result.filePath) return false; await writeFile(result.filePath, JSON.stringify(parsed, null, 2), { encoding: "utf8", mode: 0o600 }); return true;
  });
  router.register("product:fetch-wallpaper", async (_event, payload?: { readonly url?: string }) => {
    if (!payload || typeof payload.url !== "string" || payload.url.length > 2_048) throw new TypeError("Invalid wallpaper URL");
    return fetchSafeWallpaper(payload.url);
  });
  router.register("product:fetch-favicon", async (_event, payload?: { readonly url?: string }) => {
    if (!payload || typeof payload.url !== "string" || payload.url.length > 2_048) throw new TypeError("Invalid favicon URL");
    return fetchSafeFavicon(payload.url);
  });
  router.register("product:migrate-legacy-profile", async (event, payload?: { readonly content?: string }) => {
    if (!payload || typeof payload.content !== "string" || payload.content.length > 5_000_000) {
      throw new TypeError("Invalid legacy profile content");
    }
    return (await profileFor(event)).migrateLegacyProfile(payload.content);
  });
  router.register("customization:load", async (event, payload?: { readonly legacy?: unknown }) => {
    return (await profileFor(event)).loadCustomization(payload?.legacy === undefined ? undefined : boundedCustomization(payload.legacy));
  });
  router.register("customization:commit", async (event, payload?: { readonly document?: unknown }) => {
    assertNormalWindow(event);
    if (!payload || payload.document === undefined) throw new TypeError("A customization document is required");
    return (await profileFor(event)).commitCustomization(boundedCustomization(payload.document));
  });
  router.register("profile:get-data", async event => {
    const snapshot = await (await profileFor(event)).loadProfileData();
    const windowId = windows.idForWebContents(event.sender);
    if (!windowId) throw new Error("Browser window is not registered");
    return windows.isPrivate(windowId) ? { ...snapshot, history: [], notes: "", noteDocuments: [] } : snapshot;
  });
  router.register("profile:mutate", async (event, payload: unknown) => {
    const windowId = windows.idForWebContents(event.sender);
    if (!windowId) throw new Error("Browser window is not registered");
    const mutation = parseProfileDataMutation(payload);
    if (mutation.type === "workspace:delete") throw new Error("Use the workspace lifecycle command to delete an area");
    if (windows.isPrivate(windowId) && (mutation.type.startsWith("history:") || mutation.type === "notes:save" || mutation.type.startsWith("note:"))) throw new Error("Private windows cannot persist history or notes");
    if (mutation.type === "history:clear" || mutation.type === "history:delete-range" || mutation.type === "note:purge") {
      const assertContext = () => router.assertActive(event, "profile:mutate");
      const accepted = await consent.confirm(windows.require(windowId), windows.profileId(windowId), {
        title: "Confirmar exclusão",
        message: mutation.type === "note:purge" ? "Apagar permanentemente esta nota?" :
          mutation.type === "history:clear" ? "Apagar todo o histórico deste perfil?" : "Apagar o histórico do intervalo selecionado?",
        detail: "A exclusão afeta somente o perfil atual.",
        accept: "Excluir"
      }, assertContext);
      if (!accepted) throw new Error("Exclusão cancelada.");
      const storage = await profileFor(event);
      assertContext();
      return storage.applyProfileMutation(mutation);
    }
    return (await profileFor(event)).applyProfileMutation(mutation);
  });
  router.register("import:discover", async event => { assertNormalWindow(event); return (await importerFor(event)).discover(); });
  router.register("import:select-manual", async event => { assertNormalWindow(event); return (await importerFor(event)).selectManualSource(); });
  router.register("import:run", async (event, payload: unknown) => { assertNormalWindow(event); return (await importerFor(event)).import(parseImportSelection(payload)); });
  router.register("import:bookmarks-html", async event => { assertNormalWindow(event); return (await importerFor(event)).importBookmarksHtml(); });
  router.register("wallpaper:list", async event => (await wallpapersFor(event)).list());
  router.register("wallpaper:get", async (event, payload: IdPayload) => (await wallpapersFor(event)).get(idFrom(payload)));
  router.register("wallpaper:import", async event => { assertNormalWindow(event); return (await wallpapersFor(event)).importFromDialog(); });
  router.register("wallpaper:replace", async (event, payload: IdPayload) => { assertNormalWindow(event); return (await wallpapersFor(event)).replaceFromDialog(idFrom(payload)); });
  router.register("wallpaper:update", async (event, payload: unknown) => { assertNormalWindow(event); return (await wallpapersFor(event)).update(parseWallpaperLibraryUpdate(payload)); });
  router.register("wallpaper:remove", async (event, payload: IdPayload) => { assertNormalWindow(event); return (await wallpapersFor(event)).remove(idFrom(payload)); });
  router.register("wallpaper:export", async (event, payload: IdPayload) => (await wallpapersFor(event)).exportToDialog(idFrom(payload)));
  router.register("note:import-markdown", async event => {
    assertNormalWindow(event); const picked = await dialog.showOpenDialog({ title: "Importar nota Markdown", properties: ["openFile"], filters: [{ name: "Markdown", extensions: ["md", "markdown", "txt"] }] }); const path = picked.filePaths[0]; if (picked.canceled || !path) return null;
    const info = await stat(path); if (!info.isFile() || info.size > 1_000_000) throw new Error("A nota deve ter até 1 MB."); const content = await readFile(path, "utf8"); const id = `note-${randomUUID()}`; const title = basename(path, extname(path)).slice(0, 200) || "Nota importada"; const storage = await profileFor(event); await storage.applyProfileMutation({ type: "note:save", expectedRevision: 0, value: { id, kind: "note", title, content, format: "markdown", pinned: false, favorite: false, tags: ["importada"] } }); return (await storage.loadProfileData()).noteDocuments.find(note => note.id === id) ?? null;
  });
  router.register("note:export-markdown", async (event, payload: IdPayload) => {
    const note = await (await profileFor(event)).getNote(idFrom(payload)); if (!note || (note.kind ?? "note") !== "note") throw new Error("Nota não encontrada."); const cleanName = Array.from(note.title, character => character.charCodeAt(0) < 32 ? "-" : character).join("").replace(/[\\/:*?"<>|]/g, "-"); const picked = await dialog.showSaveDialog({ title: "Exportar nota Markdown", defaultPath: `${cleanName.slice(0, 100) || "moon-note"}.md`, filters: [{ name: "Markdown", extensions: ["md"] }] }); if (picked.canceled || !picked.filePath) return false; await writeFile(picked.filePath, note.content, { encoding: "utf8", mode: 0o600 }); return true;
  });
  router.register("theme:import", async event => { assertNormalWindow(event); return (await themesFor(event)).importFromDialog(); });
  router.register("theme:confirm", async (event, payload: { readonly intentId: string }) => { assertNormalWindow(event); return (await themesFor(event)).confirm(idFrom({ id: payload?.intentId })); });
  router.register("theme:cancel", async (event, payload: { readonly intentId: string }) => (await themesFor(event)).cancel(idFrom({ id: payload?.intentId })));
  router.register("default-browser:status", () => defaultBrowser.status());
  // Mexer no sistema é operação de janela normal, como o resto do que escreve
  // fora do perfil. Consultar o estado pode em qualquer janela.
  router.register("default-browser:request", event => {
    // Escreve no sistema do usuario: janela normal, nao anonima e nao de
    // convidado, como privacy-ipc e research-ipc ja exigem.
    assertNormalWindow(event);
    const windowId = windows.idForWebContents(event.sender);
    if (!windowId || windows.isGuest(windowId)) throw new Error("Use uma janela normal do Moon para mudar o navegador padrao.");
    return defaultBrowser.makeDefault();
  });
  router.register("theme:list", async event => (await themesFor(event)).list());
  router.register("theme:apply", async (event, payload: IdPayload) => (await themesFor(event)).apply(idFrom(payload)));
  router.register("theme:activate", async (event, payload: IdPayload) => { assertNormalWindow(event); return (await themesFor(event)).activate(idFrom(payload)); });
  router.register("theme:rollback", async (event, payload?: { readonly packageId?: string }) => {
    assertNormalWindow(event);
    if (!payload || typeof payload.packageId !== "string" || payload.packageId.length > 64) throw new TypeError("A valid package ID is required");
    return (await themesFor(event)).rollback(payload.packageId);
  });
  router.register("theme:remove", async (event, payload: IdPayload) => { assertNormalWindow(event); return (await themesFor(event)).remove(idFrom(payload)); });
  router.register("theme:export", async (event, payload: IdPayload) => (await themesFor(event)).export(idFrom(payload)));

  router.register("local-profile:list", () => profiles.list());
  router.register("local-profile:create", async (event, payload: unknown) => { assertNormalWindow(event); return profiles.create(parseCreateLocalProfile(payload)); });
  router.register("local-profile:update", async (event, payload: unknown) => { assertNormalWindow(event); return profiles.update(parseUpdateLocalProfile(payload)); });
  router.register("local-profile:open", async (event, payload?: { readonly id?: unknown }) => {
    assertNormalWindow(event); const sourceWindowId = windows.idForWebContents(event.sender)!; const id = parseLocalProfileId(payload?.id); const profile = profiles.require(id);
    if (id === windows.profileId(sourceWindowId)) return profile;
    await profiles.touch(id); await openProfileWindow(profile.id); setImmediate(() => windows.get(sourceWindowId)?.close()); return profile;
  });
  router.register("local-profile:create-guest", async event => { assertNormalWindow(event); const sourceWindowId = windows.idForWebContents(event.sender)!; const profile = await profiles.createGuest(); await openProfileWindow(profile.id); setImmediate(() => windows.get(sourceWindowId)?.close()); return profile; });
  router.register("local-profile:delete-summary", (event, payload?: { readonly id?: unknown }) => { assertNormalWindow(event); return profiles.deletionSummary(parseLocalProfileId(payload?.id)); });
  router.register("local-profile:delete", async (event, payload: unknown) => {
    assertNormalWindow(event); const request = parseDeleteLocalProfile(payload);
    const windowId = windows.idForWebContents(event.sender)!;
    if (windows.hasProfileWindows(request.id)) throw new Error("Feche todas as janelas deste perfil antes de excluí-lo.");
    const target = profiles.require(request.id);
    if (target.name !== request.confirmation) throw new Error("O nome digitado não corresponde ao perfil.");
    const assertContext = () => router.assertActive(event, "local-profile:delete");
    const accepted = await consent.confirm(windows.require(windowId), windows.profileId(windowId), {
      title: "Excluir perfil local",
      message: `Excluir o perfil “${consentText(target.name, 80)}”?`,
      detail: request.backup ? "Um backup local será criado antes da exclusão." : "A exclusão permanente foi selecionada sem backup.",
      accept: "Excluir perfil"
    }, assertContext);
    if (!accepted) throw new Error("Exclusão cancelada.");
    assertContext();
    if (windows.hasProfileWindows(request.id) || profiles.require(request.id) !== target) throw new Error("O perfil mudou após a revisão.");
    themeServices.delete(request.id); importerServices.delete(request.id); wallpaperServices.delete(request.id); return profiles.delete(request);
  });
}

const MAX_WALLPAPER_BYTES = 1_500_000;
const WALLPAPER_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_FAVICON_BYTES = 250_000;
const FAVICON_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/x-icon", "image/vnd.microsoft.icon"]);

function fetchSafeWallpaper(input: string): Promise<string> {
  return fetchPublicImage(input, WALLPAPER_TYPES, MAX_WALLPAPER_BYTES, 12_000, 3);
}
function fetchSafeFavicon(input: string): Promise<string> {
  return fetchPublicImage(input, FAVICON_TYPES, MAX_FAVICON_BYTES, 8_000, 2);
}
