// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { SHORTCUTS, findShortcut, findShortcutForInput, conflictingShortcuts, shortcutsByCategory } from "../../packages/shortcuts/keyboard-shortcuts.js";

/** Uma tecla como o navegador entrega. */
const tecla = (key: string, mods: { ctrl?: boolean; shift?: boolean; alt?: boolean; meta?: boolean } = {}) =>
  new KeyboardEvent("keydown", {
    key, ctrlKey: Boolean(mods.ctrl), shiftKey: Boolean(mods.shift),
    altKey: Boolean(mods.alt), metaKey: Boolean(mods.meta)
  });

const id = (key: string, mods?: Parameters<typeof tecla>[1]) => findShortcut(tecla(key, mods))?.id;

it("has no two actions on the same combination", () => {
  // Conflito silencioso: a primeira entrada venceria e a segunda nunca
  // dispararia. Este é o teste de sanidade do catálogo.
  expect(conflictingShortcuts()).toEqual([]);
});

it("does not fire a Ctrl shortcut when AltGr is used", () => {
  // No Windows AltGr chega como Ctrl+Alt. O casamento antigo (`mod && key`)
  // ignorava `altKey`, então num teclado ABNT2 o AltGr+T do usuário abria uma
  // aba nova no meio de uma digitação. Casamento estrito resolve.
  expect(id("t", { ctrl: true, alt: true })).toBeUndefined();
  expect(id("w", { ctrl: true, alt: true })).toBeUndefined();
  expect(id("e", { ctrl: true, alt: true, shift: true })).toBeUndefined();
  // e o atalho de verdade continua funcionando
  expect(id("t", { ctrl: true })).toBe("tab.new");
});

it("tells Ctrl+Tab from Ctrl+Shift+Tab, and Ctrl+R from Ctrl+Shift+R", () => {
  expect(id("Tab", { ctrl: true })).toBe("tab.next");
  expect(id("Tab", { ctrl: true, shift: true })).toBe("tab.previous");
  expect(id("r", { ctrl: true })).toBe("page.reload");
  expect(id("r", { ctrl: true, shift: true })).toBe("page.reloadBypass");
});

it("accepts the metaKey as the modifier, for macOS", () => {
  expect(id("t", { meta: true })).toBe("tab.new");
  expect(id("t", { meta: true, shift: true })).toBe("tab.reopen");
});

it("covers the standard shortcuts a browser is expected to have", () => {
  // O item B2 é "atalhos padrão completos": esta lista é o que se cobra de um
  // navegador de uso diário. Se um sair do catálogo, o teste aponta qual.
  const esperados: Record<string, string> = {
    "tab.new": "t+ctrl", "tab.close": "w+ctrl", "tab.reopen": "t+ctrl+shift",
    "page.reload": "r+ctrl", "page.reloadBypass": "r+ctrl+shift",
    "omnibox.focus": "l+ctrl", "find.open": "f+ctrl",
    "bookmark.toggle": "d+ctrl", "drawer.downloads": "j+ctrl", "drawer.history": "h+ctrl",
    // Ficou de fora do B2 por nao haver impressao no bridge; o B5 destravou.
    "page.print": "p+ctrl"
  };
  for (const [acao, combinacao] of Object.entries(esperados)) {
    const [key, ...mods] = combinacao.split("+");
    expect(id(key!, { ctrl: mods.includes("ctrl"), shift: mods.includes("shift") }), acao).toBe(acao);
  }
});

it("reloads with F5 and no modifier at all", () => {
  expect(id("F5")).toBe("page.reload");
});

it("maps Ctrl+1 through Ctrl+8 to a tab index, and Ctrl+9 to the last tab", () => {
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const atalho = findShortcut(tecla(String(n), { ctrl: true }));
    expect(atalho?.id).toBe("tab.byIndex");
    expect(atalho?.argument).toBe(n);
  }
  // Ctrl+9 é "última aba" em todo navegador, não "nona aba".
  expect(id("9", { ctrl: true })).toBe("tab.last");
});

it("does not claim plain typing", () => {
  // Sem modificador, só teclas que são atalhos de verdade respondem.
  for (const key of ["t", "w", "r", "d", "j", "h", "k", "1", "9"]) {
    expect(id(key), key).toBeUndefined();
  }
  expect(id("Escape")).toBe("escape");
  expect(id("F5")).toBe("page.reload");
});

it("describes every shortcut for the user, in Portuguese", () => {
  // O catálogo existe para poder ser mostrado: sem rótulo não serve de nada.
  for (const atalho of SHORTCUTS) {
    expect(atalho.label.length, atalho.id).toBeGreaterThan(3);
    expect(atalho.keys.length, atalho.id).toBeGreaterThan(0);
  }
});

it("groups the catalogue by category without losing any entry", () => {
  const grupos = shortcutsByCategory();
  const total = [...grupos.values()].reduce((soma, lista) => soma + lista.length, 0);
  expect(total).toBe(SHORTCUTS.length);
  expect(grupos.get("Abas")?.length).toBeGreaterThan(5);
});

it("reports a conflict when one is introduced", () => {
  // Prova que o detector detecta: sem isto, "nenhum conflito" não diz nada.
  const comConflito = [
    ...SHORTCUTS,
    { id: "settings.open" as const, combo: { mod: true, key: "t" }, keys: "Ctrl+T", label: "Duplicado de proposito", category: "Abas" as const }
  ];
  expect(conflictingShortcuts(comConflito)).toContain("ctrl+t");
});

// ---------------------------------------------------------------------------
// Adaptador do processo principal.
//
// Com o foco na página, o `keydown` da shell não vê a tecla: a página é uma
// `WebContentsView` separada. O processo principal reconhece a mesma tecla no
// `before-input-event` da view e repassa.
//
// LIMITE DESTE TESTE: ele cobre o reconhecimento, não o repasse de ponta a
// ponta. Verifiquei no app que `before-input-event` NÃO dispara para teclas
// injetadas via CDP (Playwright), então esse caminho não é exercitável por E2E
// aqui — precisa de teclado real. O mecanismo é o mesmo que o projeto já usa
// para o zoom (`installZoomShortcuts` na view).
// ---------------------------------------------------------------------------

const entrada = (over: Partial<Parameters<typeof findShortcutForInput>[0]> = {}) => ({
  type: "keyDown", key: "t", control: true, meta: false, shift: false, alt: false, ...over
});

it("recognizes a shortcut coming from the page view", () => {
  expect(findShortcutForInput(entrada())?.id).toBe("tab.new");
  expect(findShortcutForInput(entrada({ key: "r" }))?.id).toBe("page.reload");
  expect(findShortcutForInput(entrada({ key: "t", shift: true }))?.id).toBe("tab.reopen");
});

it("ignores key releases and auto-repeat from the page view", () => {
  // Sem isto, soltar a tecla contaria de novo, e segurar Ctrl+T abriria abas
  // sem parar enquanto o dedo estivesse na tecla.
  expect(findShortcutForInput(entrada({ type: "keyUp" }))).toBeUndefined();
  expect(findShortcutForInput(entrada({ isAutoRepeat: true }))).toBeUndefined();
});

it("accepts the Command key from the page view, for macOS", () => {
  expect(findShortcutForInput(entrada({ control: false, meta: true }))?.id).toBe("tab.new");
});

it("does not recognize a Ctrl shortcut when AltGr comes from the page view", () => {
  expect(findShortcutForInput(entrada({ alt: true }))).toBeUndefined();
});

it("only forwards from the page the keys Chrome also takes from the site", () => {
  // Lista de PERMISSAO: repassar impede o site de receber a tecla. Ctrl+Shift+Z
  // e refazer no Google Docs e no Figma; Ctrl+Shift+P e a paleta de comandos do
  // GitHub, do Notion e do Figma; Ctrl+, e Ctrl+K sao de muitos apps web. Roubar
  // essas seria regressao para o usuario, porque antes nenhuma chegava a shell.
  const doSite = ["drawer.focus", "commandCenter.open", "drawer.resources", "settings.open", "home.search", "escape"];
  for (const atalho of SHORTCUTS) {
    if (doSite.includes(atalho.id)) expect(atalho.fromPage, atalho.id).toBeUndefined();
    else expect(atalho.fromPage, atalho.id).toBe(true);
  }
});

it("repeats only the shortcuts where holding the key makes sense", () => {
  // Segurar Ctrl+W fecharia todas as abas; segurar Ctrl+D gravaria o favorito
  // dezenas de vezes por segundo. Andar entre abas, sim, pode repetir.
  const repetem = SHORTCUTS.filter(atalho => atalho.repeatable).map(atalho => atalho.id);
  expect([...new Set(repetem)].sort()).toEqual(["tab.next", "tab.previous"]);
});

it("drops auto-repeat from the page view, except where it is allowed", () => {
  expect(findShortcutForInput(entrada({ key: "w", isAutoRepeat: true }))).toBeUndefined();
  expect(findShortcutForInput(entrada({ key: "d", isAutoRepeat: true }))).toBeUndefined();
  expect(findShortcutForInput(entrada({ key: "Tab", isAutoRepeat: true }))?.id).toBe("tab.next");
});

it("keeps every shortcut that used to work mapped to the same action", () => {
  // Tabela de regressao do que existia antes do catalogo, uma linha por atalho.
  const antes: ReadonlyArray<readonly [string, Parameters<typeof tecla>[1], string]> = [
    ["Escape", {}, "escape"],
    [",", { ctrl: true }, "settings.open"],
    ["z", { ctrl: true, shift: true }, "drawer.focus"],
    ["p", { ctrl: true, shift: true }, "commandCenter.open"],
    ["Tab", { ctrl: true }, "tab.next"],
    ["Tab", { ctrl: true, shift: true }, "tab.previous"],
    ["e", { ctrl: true, shift: true }, "drawer.resources"],
    ["w", { ctrl: true, shift: true }, "drawer.workspaces"],
    ["n", { ctrl: true, shift: true }, "window.private"],
    ["f", { ctrl: true }, "find.open"],
    ["l", { ctrl: true }, "omnibox.focus"],
    ["k", { ctrl: true }, "home.search"],
    ["t", { ctrl: true }, "tab.new"],
    ["w", { ctrl: true }, "tab.close"],
    ["ArrowLeft", { alt: true }, "page.back"],
    ["ArrowRight", { alt: true }, "page.forward"]
  ];
  for (const [key, mods, esperado] of antes) expect(id(key, mods), esperado).toBe(esperado);
});
