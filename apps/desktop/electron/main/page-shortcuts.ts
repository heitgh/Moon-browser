import { findShortcutForInput } from "../../../../packages/shortcuts/keyboard-shortcuts.js";

/**
 * Repasse de atalho da página para a shell.
 *
 * Atalho pressionado com o foco **na página** não chega ao `keydown` da shell:
 * a página é uma `WebContentsView` separada. Sem este repasse, o Ctrl+T do
 * usuário para de funcionar no instante em que ele clica no site — e é ali que
 * ele passa o tempo todo. É o mesmo motivo pelo qual o zoom já instala
 * `before-input-event` na view (`installZoomShortcuts`).
 *
 * Mora fora do `browser-manager` e recebe tudo por parâmetro de propósito:
 * assim dá para testar com um emissor falso, sem subir Electron. O caminho de
 * ponta a ponta **não** é exercitável por E2E, porque `before-input-event` não
 * dispara para teclas injetadas via CDP pelo Playwright.
 */

export interface PageInput {
  readonly type: string;
  readonly key: string;
  readonly control: boolean;
  readonly meta: boolean;
  readonly shift: boolean;
  readonly alt: boolean;
  readonly isAutoRepeat?: boolean;
}

export interface ShellTarget {
  isDestroyed(): boolean;
  send(channel: string, payload: unknown): void;
}

export interface InputSource {
  on(event: "before-input-event", listener: (event: { preventDefault(): void }, input: PageInput) => void): unknown;
}

export const SHORTCUT_CHANNEL = "shortcuts:invoke";

export function forwardPageShortcuts(
  source: InputSource,
  /** A shell desta janela, ou nada se a janela já foi fechada. */
  resolveShell: () => ShellTarget | undefined,
  /** Esta view é a da aba ativa? Defesa em profundidade. */
  isActiveSurface: () => boolean = () => true
): void {
  source.on("before-input-event", (event, input) => {
    const shortcut = findShortcutForInput(input);
    // `fromPage` é lista de permissão: repassar impede o site de receber a
    // tecla, então só as que o próprio Chrome toma do site passam por aqui.
    if (!shortcut?.fromPage || !isActiveSurface()) return;
    // `get`, não `require`: uma janela já destruída não pode derrubar o
    // processo principal de dentro de um listener.
    const shell = resolveShell();
    if (!shell || shell.isDestroyed()) return;
    event.preventDefault();
    shell.send(SHORTCUT_CHANNEL, { id: shortcut.id, argument: shortcut.argument });
  });
}
