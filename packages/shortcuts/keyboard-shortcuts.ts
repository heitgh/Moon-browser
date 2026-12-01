/**
 * Catálogo único dos atalhos da shell (B2).
 *
 * Antes, cada atalho era um `else if` solto no `keydown` da shell. Isso trazia
 * três problemas: não havia lista para mostrar ao usuário nem para o editor de
 * atalhos; conflitos só apareciam na mão; e a comparação de modificadores era
 * frouxa — `mod && key === "t"` **ignorava `altKey`**, e no Windows AltGr é
 * Ctrl+Alt, então num teclado ABNT2 o AltGr+T do usuário abria uma aba nova.
 *
 * Aqui o casamento é estrito: cada modificador tem de bater exatamente, então
 * AltGr deixa de colidir com os atalhos de Ctrl.
 *
 * O catálogo cuida de **identificar** o atalho e descrevê-lo. Quem executa é a
 * shell, que mapeia `ShortcutId` para ação. Essa separação deixa o catálogo
 * testável sem DOM e sem a shell inteira.
 *
 * Mora em `packages/` porque os **dois** processos precisam dele: o renderer,
 * para o `keydown` da shell, e o principal, para reconhecer a mesma tecla no
 * `before-input-event` da `WebContentsView` quando o foco está no site — sem
 * isso o atalho simplesmente não existe depois que o usuário clica na página.
 * Daí a entrada normalizada `KeyChord`, com um adaptador para cada lado.
 *
 * Fora daqui ficam, de propósito, os atalhos de janela tratados pelo menu nativo
 * do Electron (nova janela, tela cheia, zoom da página, sair): o sistema
 * operacional os entrega ao menu, não ao documento.
 */

/** Tecla já normalizada: serve para `KeyboardEvent` e para o `Input` do Electron. */
export interface KeyChord {
  readonly mod: boolean;
  readonly shift: boolean;
  readonly alt: boolean;
  readonly key: string;
}

export type ShortcutId =
  | "tab.new" | "tab.close" | "tab.reopen" | "tab.next" | "tab.previous"
  | "tab.byIndex" | "tab.last"
  | "page.reload" | "page.reloadBypass" | "page.print" | "page.back" | "page.forward" | "page.home"
  | "omnibox.focus" | "home.search" | "find.open"
  | "bookmark.toggle"
  | "drawer.downloads" | "drawer.history" | "drawer.bookmarks"
  | "drawer.workspaces" | "drawer.resources" | "drawer.focus"
  | "window.private" | "settings.open" | "commandCenter.open"
  | "escape";

export type ShortcutCategory = "Abas" | "Navegação" | "Endereço e busca" | "Painéis" | "Janela e aplicativo";

interface Combo {
  readonly mod?: boolean;
  readonly shift?: boolean;
  readonly alt?: boolean;
  readonly key: string;
}

export interface Shortcut {
  readonly id: ShortcutId;
  readonly combo: Combo;
  /** Rótulo para mostrar ao usuário. */
  readonly keys: string;
  readonly label: string;
  readonly category: ShortcutCategory;
  /** Para Ctrl+1..8: qual aba. */
  readonly argument?: number;
  /**
   * Segurar a tecla repete a ação? Só faz sentido para andar entre abas.
   * Sem isto, segurar Ctrl+W fecha todas as abas e segurar Ctrl+D liga e
   * desliga o favorito dezenas de vezes por segundo, gravando cada uma.
   */
  readonly repeatable?: boolean;
  /**
   * Repassar este atalho quando o foco está na página?
   *
   * É lista de **permissão** de propósito: repassar significa impedir o site de
   * receber a tecla, então o padrão seguro é não repassar. Aqui só entram as
   * teclas que o próprio Chrome toma do site — nessas, a memória muscular do
   * usuário é a do navegador. Ctrl+Shift+Z (refazer no Google Docs e no Figma),
   * Ctrl+Shift+P (paleta de comandos no GitHub e no Notion), Ctrl+, e Ctrl+K
   * ficam de fora: são do site.
   */
  readonly fromPage?: boolean;
}

const digits: Shortcut[] = [1, 2, 3, 4, 5, 6, 7, 8].map(n => ({
  id: "tab.byIndex" as const,
  combo: { mod: true, key: String(n) },
  keys: `Ctrl+${n}`,
  label: `Ir para a aba ${n}`,
  category: "Abas" as const,
  argument: n,
  fromPage: true
}));

export const SHORTCUTS: readonly Shortcut[] = [
  { id: "tab.new", combo: { mod: true, key: "t" }, keys: "Ctrl+T", label: "Nova aba", category: "Abas" , fromPage: true },
  { id: "tab.close", combo: { mod: true, key: "w" }, keys: "Ctrl+W", label: "Fechar aba", category: "Abas" , fromPage: true },
  { id: "tab.reopen", combo: { mod: true, shift: true, key: "t" }, keys: "Ctrl+Shift+T", label: "Reabrir aba fechada", category: "Abas" , fromPage: true },
  { id: "tab.next", combo: { mod: true, key: "tab" }, keys: "Ctrl+Tab", label: "Próxima aba", category: "Abas", fromPage: true, repeatable: true },
  { id: "tab.previous", combo: { mod: true, shift: true, key: "tab" }, keys: "Ctrl+Shift+Tab", label: "Aba anterior", category: "Abas", fromPage: true, repeatable: true },
  ...digits,
  { id: "tab.last", combo: { mod: true, key: "9" }, keys: "Ctrl+9", label: "Ir para a última aba", category: "Abas" , fromPage: true },

  { id: "page.reload", combo: { mod: true, key: "r" }, keys: "Ctrl+R", label: "Recarregar a página", category: "Navegação" , fromPage: true },
  { id: "page.reload", combo: { key: "f5" }, keys: "F5", label: "Recarregar a página", category: "Navegação" , fromPage: true },
  { id: "page.reloadBypass", combo: { mod: true, shift: true, key: "r" }, keys: "Ctrl+Shift+R", label: "Recarregar ignorando o cache", category: "Navegação" , fromPage: true },
  { id: "page.back", combo: { alt: true, key: "arrowleft" }, keys: "Alt+←", label: "Voltar", category: "Navegação" , fromPage: true },
  { id: "page.forward", combo: { alt: true, key: "arrowright" }, keys: "Alt+→", label: "Avançar", category: "Navegação" , fromPage: true },
  { id: "page.home", combo: { alt: true, key: "home" }, keys: "Alt+Home", label: "Página inicial", category: "Navegação" , fromPage: true },
  { id: "page.print", combo: { mod: true, key: "p" }, keys: "Ctrl+P", label: "Imprimir a página", category: "Navegação", fromPage: true },

  { id: "omnibox.focus", combo: { mod: true, key: "l" }, keys: "Ctrl+L", label: "Focar a barra de endereço", category: "Endereço e busca" , fromPage: true },
  { id: "home.search", combo: { mod: true, key: "k" }, keys: "Ctrl+K", label: "Buscar na página inicial", category: "Endereço e busca" },
  { id: "find.open", combo: { mod: true, key: "f" }, keys: "Ctrl+F", label: "Buscar na página", category: "Endereço e busca" , fromPage: true },

  { id: "bookmark.toggle", combo: { mod: true, key: "d" }, keys: "Ctrl+D", label: "Adicionar ou remover dos favoritos", category: "Painéis" , fromPage: true },
  { id: "drawer.bookmarks", combo: { mod: true, shift: true, key: "o" }, keys: "Ctrl+Shift+O", label: "Favoritos", category: "Painéis" , fromPage: true },
  { id: "drawer.downloads", combo: { mod: true, key: "j" }, keys: "Ctrl+J", label: "Downloads", category: "Painéis" , fromPage: true },
  { id: "drawer.history", combo: { mod: true, key: "h" }, keys: "Ctrl+H", label: "Histórico", category: "Painéis" , fromPage: true },
  { id: "drawer.workspaces", combo: { mod: true, shift: true, key: "w" }, keys: "Ctrl+Shift+W", label: "Áreas de trabalho", category: "Painéis" , fromPage: true },
  { id: "drawer.resources", combo: { mod: true, shift: true, key: "e" }, keys: "Ctrl+Shift+E", label: "Recursos", category: "Painéis" },
  { id: "drawer.focus", combo: { mod: true, shift: true, key: "z" }, keys: "Ctrl+Shift+Z", label: "Sessão de foco", category: "Painéis" },

  { id: "window.private", combo: { mod: true, shift: true, key: "n" }, keys: "Ctrl+Shift+N", label: "Nova janela anônima", category: "Janela e aplicativo" , fromPage: true },
  { id: "settings.open", combo: { mod: true, key: "," }, keys: "Ctrl+,", label: "Configurações", category: "Janela e aplicativo" },
  { id: "commandCenter.open", combo: { mod: true, shift: true, key: "p" }, keys: "Ctrl+Shift+P", label: "Central de comandos", category: "Janela e aplicativo" },
  { id: "escape", combo: { key: "escape" }, keys: "Esc", label: "Fechar o que está aberto ou parar o carregamento", category: "Janela e aplicativo" }
];

/**
 * Casamento estrito: todo modificador tem de bater. É o que impede AltGr
 * (Ctrl+Alt no Windows) de disparar os atalhos de Ctrl.
 */
function matches(chord: KeyChord, combo: Combo): boolean {
  return chord.mod === Boolean(combo.mod)
    && chord.shift === Boolean(combo.shift)
    && chord.alt === Boolean(combo.alt)
    && chord.key.toLowerCase() === combo.key.toLowerCase();
}

export function findShortcutForChord(chord: KeyChord): Shortcut | undefined {
  return SHORTCUTS.find(shortcut => matches(chord, shortcut.combo));
}

/** Adaptador do renderer. */
export function findShortcut(event: KeyboardEvent): Shortcut | undefined {
  return findShortcutForChord({
    mod: event.ctrlKey || event.metaKey,
    shift: event.shiftKey,
    alt: event.altKey,
    key: event.key
  });
}

/**
 * Adaptador do processo principal, para o `before-input-event` da view da
 * página. `isAutoRepeat` fica de fora: segurar Ctrl+T não abre vinte abas.
 */
export function findShortcutForInput(input: {
  readonly type: string; readonly key: string;
  readonly control: boolean; readonly meta: boolean;
  readonly shift: boolean; readonly alt: boolean;
  readonly isAutoRepeat?: boolean;
}): Shortcut | undefined {
  if (input.type !== "keyDown") return undefined;
  const shortcut = findShortcutForChord({
    mod: input.control || input.meta,
    shift: input.shift,
    alt: input.alt,
    key: input.key
  });
  // Segurar a tecla só repete onde repetir faz sentido: andar entre abas. Em
  // Ctrl+W repetiria até fechar todas, em Ctrl+D gravaria o favorito dezenas
  // de vezes por segundo.
  if (input.isAutoRepeat && !shortcut?.repeatable) return undefined;
  return shortcut;
}

/** Rótulo canônico de uma combinação, para a UI e para mensagens de conflito. */
function comboLabel(combo: Combo): string {
  return [combo.mod && "Ctrl", combo.shift && "Shift", combo.alt && "Alt", combo.key].filter(Boolean).join("+").toLowerCase();
}

/**
 * Duas entradas com a mesma combinação e ações diferentes. A primeira venceria
 * em silêncio, então isto é teste de sanidade do catálogo — e a base do
 * verificador de conflitos do editor de atalhos, que vem depois.
 */
export function conflictingShortcuts(catalog: readonly Shortcut[] = SHORTCUTS): readonly string[] {
  const porCombinacao = new Map<string, Set<string>>();
  for (const shortcut of catalog) {
    const chave = comboLabel(shortcut.combo);
    const acoes = porCombinacao.get(chave) ?? new Set<string>();
    acoes.add(`${shortcut.id}${shortcut.argument ?? ""}`);
    porCombinacao.set(chave, acoes);
  }
  return [...porCombinacao].filter(([, acoes]) => acoes.size > 1).map(([chave]) => chave);
}

/** Agrupado por categoria, na ordem do catálogo: para a tela de atalhos. */
export function shortcutsByCategory(): ReadonlyMap<ShortcutCategory, readonly Shortcut[]> {
  const grupos = new Map<ShortcutCategory, Shortcut[]>();
  for (const shortcut of SHORTCUTS) {
    const lista = grupos.get(shortcut.category) ?? [];
    lista.push(shortcut);
    grupos.set(shortcut.category, lista);
  }
  return grupos;
}
