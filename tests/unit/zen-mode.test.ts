// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ZenMode } from "../../ui/zen/zen-mode.js";
import { ZenGlance } from "../../ui/zen/zen-glance.js";
import { ZenEssentials } from "../../ui/zen/zen-essentials.js";
import type { ZenSettings } from "../../ui/zen/zen-settings.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeRoot(): HTMLElement {
  const el = document.createElement("div");
  el.requestFullscreen = vi.fn().mockResolvedValue(undefined);
  return el;
}

const baseSettings: ZenSettings = {
  hideToolbar: true,
  hideSidebar: true,
  dimInactive: false,
  enterFullscreen: false,
  escapeToExit: true,
  glance: { enabled: false, edgePx: 8, revealMs: 150, hideMs: 400 },
  compactMode: false,
};

// ---------------------------------------------------------------------------
// ZenMode core
// ---------------------------------------------------------------------------

describe("ZenMode — ativar / desativar", () => {
  it("começa inativo", () => {
    const mode = new ZenMode(makeRoot(), baseSettings);
    expect(mode.active).toBe(false);
  });

  it("entra no modo zen", async () => {
    const root = makeRoot();
    const mode = new ZenMode(root, baseSettings);
    await mode.enter();
    expect(mode.active).toBe(true);
    expect(root.dataset["zen"]).toBe("true");
  });

  it("sai do modo zen", async () => {
    const root = makeRoot();
    const mode = new ZenMode(root, baseSettings);
    await mode.enter();
    await mode.exit();
    expect(mode.active).toBe(false);
    expect(root.dataset["zen"]).toBeUndefined();
  });

  it("toggle alterna o estado", async () => {
    const mode = new ZenMode(makeRoot(), baseSettings);
    await mode.toggle();
    expect(mode.active).toBe(true);
    await mode.toggle();
    expect(mode.active).toBe(false);
  });

  it("enter() é idempotente — não entra duas vezes", async () => {
    const root = makeRoot();
    const mode = new ZenMode(root, baseSettings);
    await mode.enter();
    await mode.enter();
    expect(root.requestFullscreen).not.toHaveBeenCalled();
    expect(mode.active).toBe(true);
  });

  it("solicita fullscreen quando enterFullscreen=true", async () => {
    const root = makeRoot();
    const mode = new ZenMode(root, { ...baseSettings, enterFullscreen: true });
    await mode.enter();
    expect(root.requestFullscreen).toHaveBeenCalledOnce();
  });

  it("não solicita fullscreen quando enterFullscreen=false", async () => {
    const root = makeRoot();
    const mode = new ZenMode(root, baseSettings);
    await mode.enter();
    expect(root.requestFullscreen).not.toHaveBeenCalled();
  });
});

describe("ZenMode — modo compacto", () => {
  it("aplica data-zen-compact quando compactMode=true", async () => {
    const root = makeRoot();
    const mode = new ZenMode(root, { ...baseSettings, compactMode: true });
    await mode.enter();
    expect(root.dataset["zenCompact"]).toBe("true");
  });

  it("não aplica data-zen-compact quando compactMode=false", async () => {
    const root = makeRoot();
    const mode = new ZenMode(root, baseSettings);
    await mode.enter();
    expect(root.dataset["zenCompact"]).toBeUndefined();
  });

  it("remove data-zen-compact ao sair", async () => {
    const root = makeRoot();
    const mode = new ZenMode(root, { ...baseSettings, compactMode: true });
    await mode.enter();
    await mode.exit();
    expect(root.dataset["zenCompact"]).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// ZenGlance
// ---------------------------------------------------------------------------

describe("ZenGlance — revelar UI ao mover para a borda", () => {
  let root: HTMLElement;
  let glance: ZenGlance;

  beforeEach(() => {
    root = makeRoot();
    glance = new ZenGlance(root, { edgePx: 8, revealMs: 0, hideMs: 0 });
  });

  it("começa sem revelar", () => {
    expect(glance.revealed).toBe(false);
  });

  it("revela ao mover mouse para a borda superior (y <= edgePx)", async () => {
    Object.defineProperty(root, "clientHeight", { value: 600, configurable: true });
    await glance.onMouseMove(5, 4);
    expect(glance.revealed).toBe(true);
    expect(root.dataset["zenGlance"]).toBe("top");
  });

  it("revela ao mover para a borda esquerda (x <= edgePx)", async () => {
    Object.defineProperty(root, "clientWidth", { value: 800, configurable: true });
    await glance.onMouseMove(3, 100);
    expect(glance.revealed).toBe(true);
    expect(root.dataset["zenGlance"]).toBe("left");
  });

  it("não revela quando mouse está longe da borda", async () => {
    Object.defineProperty(root, "clientHeight", { value: 600, configurable: true });
    Object.defineProperty(root, "clientWidth", { value: 800, configurable: true });
    await glance.onMouseMove(100, 100);
    expect(glance.revealed).toBe(false);
  });

  it("esconde depois de mover para longe da borda", async () => {
    Object.defineProperty(root, "clientHeight", { value: 600, configurable: true });
    Object.defineProperty(root, "clientWidth", { value: 800, configurable: true });
    await glance.onMouseMove(5, 4);
    expect(glance.revealed).toBe(true);
    await glance.onMouseMove(200, 200);
    expect(glance.revealed).toBe(false);
    expect(root.dataset["zenGlance"]).toBeUndefined();
  });

  it("dispose remove o estado do root", () => {
    root.dataset["zenGlance"] = "top";
    glance.dispose();
    expect(root.dataset["zenGlance"]).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// ZenEssentials
// ---------------------------------------------------------------------------

describe("ZenEssentials — painel flutuante mínimo", () => {
  it("cria o painel no DOM quando montado", () => {
    const root = document.createElement("div");
    document.body.appendChild(root);
    const essentials = new ZenEssentials(root);
    essentials.mount();
    expect(root.querySelector("[data-zen-essentials]")).not.toBeNull();
    essentials.unmount();
    document.body.removeChild(root);
  });

  it("remove o painel ao desmontar", () => {
    const root = document.createElement("div");
    document.body.appendChild(root);
    const essentials = new ZenEssentials(root);
    essentials.mount();
    essentials.unmount();
    expect(root.querySelector("[data-zen-essentials]")).toBeNull();
    document.body.removeChild(root);
  });

  it("não monta duas vezes", () => {
    const root = document.createElement("div");
    document.body.appendChild(root);
    const essentials = new ZenEssentials(root);
    essentials.mount();
    essentials.mount();
    expect(root.querySelectorAll("[data-zen-essentials]")).toHaveLength(1);
    essentials.unmount();
    document.body.removeChild(root);
  });

  it("expõe os slots de ação registrados", () => {
    const root = document.createElement("div");
    const essentials = new ZenEssentials(root);
    const handler = vi.fn();
    essentials.registerAction("back", handler);
    expect(essentials.hasAction("back")).toBe(true);
  });

  it("dispara a ação registrada quando invocada", () => {
    const root = document.createElement("div");
    const essentials = new ZenEssentials(root);
    const handler = vi.fn();
    essentials.registerAction("back", handler);
    essentials.invokeAction("back");
    expect(handler).toHaveBeenCalledOnce();
  });

  it("não explode ao invocar ação não registrada", () => {
    const root = document.createElement("div");
    const essentials = new ZenEssentials(root);
    expect(() => essentials.invokeAction("naoexiste")).not.toThrow();
  });
});
