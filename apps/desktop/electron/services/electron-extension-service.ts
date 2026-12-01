import type {
  ExtensionPlatform,
  InstalledExtension,
  ExtensionManifest,
  ExtensionState,
  ExtensionPermission,
  ExtensionPermissionRequest,
  ExtensionPermissionResult,
} from "@moon/platform";
import { session } from "electron";
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync, rmSync, readdirSync, statSync } from "node:fs";
import { join, basename } from "node:path";
import { randomUUID } from "node:crypto";

interface StoredExtension {
  readonly id: string;
  readonly installPath: string;
  readonly state: ExtensionState;
  readonly installedAt: number;
  readonly updatedAt: number;
  readonly permissions: Partial<Record<ExtensionPermission, boolean>>;
}

interface ExtensionsStore {
  extensions: StoredExtension[];
}

export class ElectronNativeExtensionService implements ExtensionPlatform {
  readonly #storeFile: string;
  readonly #extensionsDir: string;
  #store: ExtensionsStore;

  constructor(userDataPath: string) {
    this.#extensionsDir = join(userDataPath, "extensions");
    this.#storeFile = join(this.#extensionsDir, "store.json");
    if (!existsSync(this.#extensionsDir)) mkdirSync(this.#extensionsDir, { recursive: true });
    this.#store = existsSync(this.#storeFile)
      ? (JSON.parse(readFileSync(this.#storeFile, "utf8")) as ExtensionsStore)
      : { extensions: [] };
  }

  #save(): void {
    writeFileSync(this.#storeFile, JSON.stringify(this.#store, null, 2), "utf8");
  }

  #parseManifest(installPath: string): ExtensionManifest {
    const raw = JSON.parse(readFileSync(join(installPath, "manifest.json"), "utf8")) as Record<string, unknown>;
    return {
      manifestVersion: (raw["manifest_version"] as number) ?? 2,
      id: (raw["key"] as string) ?? basename(installPath),
      name: (raw["name"] as string) ?? "Unnamed Extension",
      version: (raw["version"] as string) ?? "0.0.0",
      description: raw["description"] as string | undefined,
      permissions: Array.isArray(raw["permissions"]) ? (raw["permissions"] as ExtensionPermission[]) : [],
      hostPermissions: Array.isArray(raw["host_permissions"]) ? (raw["host_permissions"] as string[]) : [],
      background: raw["background"] as ExtensionManifest["background"] | undefined,
      contentScripts: raw["content_scripts"] as ExtensionManifest["contentScripts"] | undefined,
      action: raw["action"] as ExtensionManifest["action"] | undefined,
      optionsPage: raw["options_page"] as string | undefined,
    };
  }

  #toInstalled(stored: StoredExtension): InstalledExtension {
    const manifest = this.#parseManifest(stored.installPath);
    return { id: stored.id, manifest, state: stored.state, installPath: stored.installPath, installedAt: stored.installedAt, updatedAt: stored.updatedAt };
  }

  async install(packagePath: string): Promise<InstalledExtension> {
    const manifest = this.#parseManifest(packagePath);
    const id = manifest.id || randomUUID();
    const dest = join(this.#extensionsDir, id);

    // Copy extension directory to extensions store
    if (!existsSync(dest)) mkdirSync(dest, { recursive: true });
    this.#copyDir(packagePath, dest);

    const existing = this.#store.extensions.findIndex(e => e.id === id);
    const now = Date.now();
    const stored: StoredExtension = { id, installPath: dest, state: "installed", installedAt: existing >= 0 ? this.#store.extensions[existing]!.installedAt : now, updatedAt: now, permissions: {} };
    if (existing >= 0) this.#store.extensions[existing] = stored;
    else this.#store.extensions.push(stored);
    this.#save();
    return this.#toInstalled(stored);
  }

  async uninstall(extensionId: string): Promise<void> {
    const stored = this.#store.extensions.find(e => e.id === extensionId);
    if (!stored) return;
    try { session.defaultSession.removeExtension(extensionId); } catch { /* not loaded */ }
    if (existsSync(stored.installPath)) rmSync(stored.installPath, { recursive: true, force: true });
    this.#store.extensions = this.#store.extensions.filter(e => e.id !== extensionId);
    this.#save();
  }

  async enable(extensionId: string): Promise<void> {
    const idx = this.#store.extensions.findIndex(e => e.id === extensionId);
    if (idx < 0) throw new Error(`Extension not found: ${extensionId}`);
    const stored = this.#store.extensions[idx]!;
    await session.defaultSession.loadExtension(stored.installPath, { allowFileAccess: false });
    this.#store.extensions[idx] = { ...stored, state: "enabled", updatedAt: Date.now() };
    this.#save();
  }

  async disable(extensionId: string): Promise<void> {
    const idx = this.#store.extensions.findIndex(e => e.id === extensionId);
    if (idx < 0) throw new Error(`Extension not found: ${extensionId}`);
    try { session.defaultSession.removeExtension(extensionId); } catch { /* ok */ }
    this.#store.extensions[idx] = { ...this.#store.extensions[idx]!, state: "disabled", updatedAt: Date.now() };
    this.#save();
  }

  async reload(extensionId: string): Promise<void> {
    await this.disable(extensionId);
    await this.enable(extensionId);
  }

  async get(extensionId: string): Promise<InstalledExtension | null> {
    const stored = this.#store.extensions.find(e => e.id === extensionId);
    return stored ? this.#toInstalled(stored) : null;
  }

  async list(): Promise<readonly InstalledExtension[]> {
    return this.#store.extensions.map(s => this.#toInstalled(s));
  }

  async requestPermission(request: ExtensionPermissionRequest): Promise<ExtensionPermissionResult> {
    // Auto-grant safe permissions; block dangerous ones by default (UI prompt deferred)
    const safe: ExtensionPermission[] = ["storage", "notifications", "contextMenus", "scripting", "tabs", "activeTab", "history", "bookmarks"];
    const granted = safe.includes(request.permission);
    if (granted) await this.grantPermission(request.extensionId, request.permission);
    return { extensionId: request.extensionId, permission: request.permission, granted };
  }

  async getPermission(extensionId: string, permission: ExtensionPermission): Promise<boolean> {
    const stored = this.#store.extensions.find(e => e.id === extensionId);
    return stored?.permissions[permission] ?? false;
  }

  async grantPermission(extensionId: string, permission: ExtensionPermission): Promise<void> {
    const idx = this.#store.extensions.findIndex(e => e.id === extensionId);
    if (idx < 0) return;
    this.#store.extensions[idx] = { ...this.#store.extensions[idx]!, permissions: { ...this.#store.extensions[idx]!.permissions, [permission]: true }, updatedAt: Date.now() };
    this.#save();
  }

  async revokePermission(extensionId: string, permission: ExtensionPermission): Promise<void> {
    const idx = this.#store.extensions.findIndex(e => e.id === extensionId);
    if (idx < 0) return;
    const perms = { ...this.#store.extensions[idx]!.permissions };
    delete perms[permission];
    this.#store.extensions[idx] = { ...this.#store.extensions[idx]!, permissions: perms, updatedAt: Date.now() };
    this.#save();
  }

  async executeScript(_extensionId: string, _tabId: string, _script: string): Promise<unknown> {
    return null;
  }

  async sendMessage(_extensionId: string, _message: unknown): Promise<unknown> {
    return null;
  }

  async shutdown(): Promise<void> {
    for (const ext of this.#store.extensions.filter(e => e.state === "enabled")) {
      try { session.defaultSession.removeExtension(ext.id); } catch { /* ok */ }
    }
  }

  /** Restore previously enabled extensions on startup */
  async restoreEnabled(): Promise<void> {
    for (const ext of this.#store.extensions.filter(e => e.state === "enabled")) {
      try { await session.defaultSession.loadExtension(ext.installPath, { allowFileAccess: false }); }
      catch (err) { console.warn(`Moon Extensions: failed to restore ${ext.id}`, err); }
    }
  }

  #copyDir(src: string, dest: string): void {
    for (const entry of readdirSync(src)) {
      const srcPath = join(src, entry);
      const destPath = join(dest, entry);
      if (statSync(srcPath).isDirectory()) {
        mkdirSync(destPath, { recursive: true });
        this.#copyDir(srcPath, destPath);
      } else {
        copyFileSync(srcPath, destPath);
      }
    }
  }
}
