import { describe, it, expect, beforeEach } from "vitest";
import { TabStackManager } from "../../packages/core/tabs/tab-stack-manager.js";
import type { TabModel } from "../../packages/core/models/tab-model.js";

// ---------------------------------------------------------------------------
// Factory helpers
// ---------------------------------------------------------------------------

let _seq = 0;
function tabId(): string {
  return `tab-${++_seq}`;
}

function makeTab(override: Partial<TabModel> = {}): TabModel {
  const id = override.id ?? tabId();
  return {
    id,
    windowId: "win-1",
    url: `https://example.com/${id}`,
    title: `Page ${id}`,
    position: 0,
    active: false,
    pinned: false,
    muted: false,
    audible: false,
    discarded: false,
    private: false,
    loadingState: "idle",
    canGoBack: false,
    canGoForward: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    lastAccessedAt: Date.now(),
    ...override
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("TabStackManager — criar stacks", () => {
  let mgr: TabStackManager;

  beforeEach(() => {
    mgr = new TabStackManager();
    _seq = 0;
  });

  it("começa sem stacks", () => {
    expect(mgr.list()).toHaveLength(0);
  });

  it("cria um stack com dois tabs", () => {
    const t1 = makeTab();
    const t2 = makeTab();
    const stack = mgr.create("Trabalho", [t1, t2]);
    expect(stack.model.name).toBe("Trabalho");
    expect(stack.tabIds).toHaveLength(2);
    expect(mgr.list()).toHaveLength(1);
  });

  it("cria stack com cor opcional", () => {
    const t1 = makeTab();
    const stack = mgr.create("Dev", [t1], { color: "#6366f1" });
    expect(stack.model.color).toBe("#6366f1");
  });

  it("retorna stack por id", () => {
    const t1 = makeTab();
    const stack = mgr.create("S1", [t1]);
    expect(mgr.get(stack.model.id)).toBe(stack);
  });

  it("retorna undefined para id desconhecido", () => {
    expect(mgr.get("nao-existe")).toBeUndefined();
  });
});

describe("TabStackManager — adicionar e remover tabs", () => {
  let mgr: TabStackManager;

  beforeEach(() => {
    mgr = new TabStackManager();
    _seq = 0;
  });

  it("adiciona um tab a um stack existente", () => {
    const t1 = makeTab();
    const t2 = makeTab();
    const stack = mgr.create("S1", [t1]);
    mgr.addTab(stack.model.id, t2);
    expect(stack.tabIds).toHaveLength(2);
    expect(stack.has(t2.id)).toBe(true);
  });

  it("remove um tab do stack", () => {
    const t1 = makeTab();
    const t2 = makeTab();
    const stack = mgr.create("S1", [t1, t2]);
    mgr.removeTab(stack.model.id, t1.id);
    expect(stack.tabIds).toHaveLength(1);
    expect(stack.has(t1.id)).toBe(false);
  });

  it("dissolve o stack quando remover o último tab", () => {
    const t1 = makeTab();
    const stack = mgr.create("S1", [t1]);
    mgr.removeTab(stack.model.id, t1.id);
    expect(mgr.list()).toHaveLength(0);
  });

  it("lança erro ao adicionar tab em stack inexistente", () => {
    expect(() => mgr.addTab("nao-existe", makeTab())).toThrow(/stack/i);
  });
});

describe("TabStackManager — localizar stack de um tab", () => {
  let mgr: TabStackManager;

  beforeEach(() => {
    mgr = new TabStackManager();
    _seq = 0;
  });

  it("retorna o stack que contém o tab", () => {
    const t1 = makeTab();
    const stack = mgr.create("S1", [t1]);
    expect(mgr.stackOf(t1.id)).toBe(stack);
  });

  it("retorna undefined para tab sem stack", () => {
    expect(mgr.stackOf("tab-solto")).toBeUndefined();
  });

  it("um tab só pode pertencer a um stack", () => {
    const t1 = makeTab();
    const s1 = mgr.create("S1", [t1]);
    const s2 = mgr.create("S2", [makeTab()]);
    mgr.addTab(s2.model.id, t1);
    // Deve ter saído de s1 e entrado em s2
    expect(mgr.stackOf(t1.id)).toBe(s2);
    expect(s1.has(t1.id)).toBe(false);
  });
});

describe("TabStackManager — colapsar / expandir", () => {
  let mgr: TabStackManager;

  beforeEach(() => {
    mgr = new TabStackManager();
    _seq = 0;
  });

  it("colapsa o stack", () => {
    const stack = mgr.create("S1", [makeTab()]);
    mgr.setCollapsed(stack.model.id, true);
    expect(stack.model.collapsed).toBe(true);
  });

  it("expande o stack", () => {
    const stack = mgr.create("S1", [makeTab()]);
    mgr.setCollapsed(stack.model.id, true);
    mgr.setCollapsed(stack.model.id, false);
    expect(stack.model.collapsed).toBe(false);
  });
});

describe("TabStackManager — renomear e dissolver", () => {
  let mgr: TabStackManager;

  beforeEach(() => {
    mgr = new TabStackManager();
    _seq = 0;
  });

  it("renomeia o stack", () => {
    const stack = mgr.create("Antigo", [makeTab()]);
    mgr.rename(stack.model.id, "Novo");
    expect(stack.model.name).toBe("Novo");
  });

  it("dissolve o stack explicitamente", () => {
    const stack = mgr.create("S1", [makeTab(), makeTab()]);
    mgr.dissolve(stack.model.id);
    expect(mgr.list()).toHaveLength(0);
  });

  it("retorna os tabIds ao dissolver", () => {
    const t1 = makeTab();
    const t2 = makeTab();
    const stack = mgr.create("S1", [t1, t2]);
    const returned = mgr.dissolve(stack.model.id);
    expect(returned).toHaveLength(2);
    expect(returned).toContain(t1.id);
    expect(returned).toContain(t2.id);
  });
});

describe("TabStackManager — mesclar dois stacks", () => {
  let mgr: TabStackManager;

  beforeEach(() => {
    mgr = new TabStackManager();
    _seq = 0;
  });

  it("mescla dois stacks em um", () => {
    const t1 = makeTab();
    const t2 = makeTab();
    const s1 = mgr.create("A", [t1]);
    const s2 = mgr.create("B", [t2]);
    const merged = mgr.merge(s1.model.id, s2.model.id, "AB");
    expect(merged.tabIds).toHaveLength(2);
    expect(merged.has(t1.id)).toBe(true);
    expect(merged.has(t2.id)).toBe(true);
    expect(mgr.list()).toHaveLength(1);
  });

  it("lança erro ao mesclar um stack inexistente", () => {
    const s1 = mgr.create("A", [makeTab()]);
    expect(() => mgr.merge(s1.model.id, "nao-existe", "X")).toThrow(/stack/i);
  });
});
