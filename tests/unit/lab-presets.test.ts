// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { CustomizationStore } from "../../ui/customization/customization-store.js";
import { createLabPresetLayout } from "../../ui/lab/lab-presets.js";

afterEach(() => localStorage.clear());

it("commits a layout-only preset and preserves manual changes on undo", async () => {
  const commit = vi.fn(async document => document);
  const store = CustomizationStore.load(localStorage, commit);
  expect(store.set("appearance.wallpaper.opacity", 0.67)).toBe(true);
  expect(store.set("appearance.colors.accent", "#6aa9e4")).toBe(true);
  expect(store.set("layout.sidebar.width", 84)).toBe(true);
  const before = store.config;

  const controller = createLabPresetLayout(store, () => true);
  const diff = await controller.apply("focus");

  expect(diff).toEqual({ scope: "global", before: { density: "compact", tabs: "top" }, after: { density: "compact", tabs: "left" } });
  expect(store.config.appearance).toEqual(before.appearance);
  expect(store.config.home).toEqual(before.home);
  expect(store.config.layout.sidebar).toEqual(before.layout.sidebar);
  expect(commit).toHaveBeenCalledTimes(1);

  const reloaded = CustomizationStore.load(localStorage, commit);
  expect(reloaded.config.layout.tabs.position).toBe("left");
  expect(reloaded.set("layout.density", "touch")).toBe(true);
  await createLabPresetLayout(reloaded, () => true).undo(diff!);
  expect(reloaded.config.layout.tabs.position).toBe("top");
  expect(reloaded.config.layout.density).toBe("touch");
  expect(reloaded.config.appearance).toEqual(before.appearance);
});

it("adds no changes during startup or when switching to Custom", async () => {
  const commit = vi.fn(async document => document);
  const store = CustomizationStore.load(localStorage, commit);
  expect(store.set("layout.tabs.position", "right")).toBe(true);
  const before = store.document;
  const controller = createLabPresetLayout(store, () => false);

  expect(store.document).toEqual(before);
  await expect(controller.apply("custom")).resolves.toBeNull();
  await expect(controller.apply("focus")).rejects.toThrow("carregamento");
  expect(store.document).toEqual(before);
  expect(commit).not.toHaveBeenCalled();
});

it("does not overwrite an active Studio draft or leave a failed commit applied", async () => {
  const store = CustomizationStore.load(localStorage, async () => { throw new Error("Falha ao gravar"); });
  const before = store.document;
  const controller = createLabPresetLayout(store, () => true);
  store.beginPreview();
  expect(store.set("layout.tabs.position", "right")).toBe(true);
  await expect(controller.apply("focus")).rejects.toThrow("Moon Studio");
  expect(store.config.layout.tabs.position).toBe("right");
  store.cancelPreview();

  await expect(controller.apply("focus")).rejects.toThrow("Falha ao gravar");
  expect(store.document).toEqual(before);
  expect(store.previewing).toBe(false);
});

it("restricts workspace undo to the original scope", async () => {
  const store = CustomizationStore.load(localStorage);
  store.setWorkspace("first");
  store.setScope("workspace");
  const controller = createLabPresetLayout(store, () => true);
  const diff = await controller.apply("focus");

  store.setWorkspace("second");
  await expect(controller.undo(diff!)).rejects.toThrow("escopo");
  expect(store.config.layout.tabs.position).toBe("top");
  store.setWorkspace("first");
  await controller.undo(diff!);
  expect(store.config.layout.tabs.position).toBe("top");
});
