// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { createDefaultCustomization, validateCustomization } from "../../ui/customization/customization-schema.js";
import { CustomizationApplier } from "../../ui/customization/customization-applier.js";

it("imports the Moon-tests v3 palette into v4 without losing independent colors", () => {
  const source = JSON.parse(JSON.stringify(createDefaultCustomization()));
  source.version = 3;
  delete source.global.appearance.regions;
  Object.assign(source.global.appearance.colors, {
    tabBar: "#182030", toolbar: "#203040", activeTab: "#304050",
    shortcutBackground: "#405060", shortcutText: "#ffffff",
  });
  const migrated = validateCustomization(source);
  expect(migrated.version).toBe(4);
  expect(migrated.global.appearance.regions).toMatchObject({ tabs: "#182030", toolbar: "#203040" });
  expect(validateCustomization(JSON.parse(JSON.stringify(migrated)))).toEqual(migrated);
  const root = document.createElement("div");
  const applier = new CustomizationApplier(root);
  applier.apply(migrated.global);
  expect(root.style.getPropertyValue("--moon-active-tab")).toBe("#304050");
  expect(root.style.getPropertyValue("--moon-shortcut-text")).toBe("#ffffff");
  applier.dispose();
});

it("rejects invalid UI colors and keeps v4 region customizations authoritative", () => {
  const source = JSON.parse(JSON.stringify(createDefaultCustomization()));
  source.global.appearance.colors.tabBar = "#ffffff";
  expect(validateCustomization(source).global.appearance.regions.tabs).toBe(source.global.appearance.regions.tabs);
  source.global.appearance.colors.activeTab = "url(https://example.com)";
  expect(() => validateCustomization(source)).toThrow();
});
