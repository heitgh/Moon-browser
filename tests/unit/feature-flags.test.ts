import { describe, expect, it } from "vitest";
import { DEFAULT_FEATURE_FLAGS, featureEnabled, RELEASE_GATED_FEATURE_FLAGS } from "../../config/feature-flags.js";

describe("release feature gates", () => {
  it("keeps Moon Intelligence unavailable even when an override requests it", () => {
    expect(DEFAULT_FEATURE_FLAGS.ai).toBe(false);
    expect(RELEASE_GATED_FEATURE_FLAGS.has("ai")).toBe(true);
    expect(featureEnabled(DEFAULT_FEATURE_FLAGS, "ai", { ai: true })).toBe(false);
  });

  it("keeps cloud sync release-gated without an official provider", () => {
    expect(DEFAULT_FEATURE_FLAGS["mobile-sync"]).toBe(false);
    expect(RELEASE_GATED_FEATURE_FLAGS.has("mobile-sync")).toBe(true);
    expect(featureEnabled(DEFAULT_FEATURE_FLAGS, "mobile-sync", { "mobile-sync": true })).toBe(false);
  });

  it("ships find in page on by default and still allows turning it off", () => {
    // Buscar na página é funcionalidade básica: liga por padrão, mas segue
    // com interruptor para desligar sem publicar build novo.
    expect(DEFAULT_FEATURE_FLAGS["find-in-page"]).toBe(true);
    expect(RELEASE_GATED_FEATURE_FLAGS.has("find-in-page")).toBe(false);
    expect(featureEnabled(DEFAULT_FEATURE_FLAGS, "find-in-page", { "find-in-page": false })).toBe(false);
  });

  it("still resolves ordinary feature overrides", () => {
    expect(featureEnabled(DEFAULT_FEATURE_FLAGS, "experimental-ui", { "experimental-ui": true })).toBe(true);
  });
});
