import { expect, it, vi } from "vitest";
import { forwardPageShortcuts, SHORTCUT_CHANNEL, type PageInput } from "../../apps/desktop/electron/main/page-shortcuts.js";

/**
 * Repasse da página para a shell, testado com emissor falso.
 *
 * Isto cobre o **repasse**, que o E2E não alcança: verifiquei no app que
 * `before-input-event` não dispara para teclas injetadas via CDP pelo
 * Playwright. O que continua sem verificação é a ligação do Electron em si —
 * que esse evento chega com teclado real.
 */

type Listener = (event: { preventDefault(): void }, input: PageInput) => void;

function montar(options: { shell?: { isDestroyed(): boolean; send: ReturnType<typeof vi.fn> }; ativa?: boolean } = {}) {
  let listener: Listener | undefined;
  const source = { on: (_evento: "before-input-event", handler: Listener) => { listener = handler; } };
  const shell = options.shell ?? { isDestroyed: () => false, send: vi.fn() };
  forwardPageShortcuts(source, () => shell as never, () => options.ativa ?? true);
  const tecla = (over: Partial<PageInput> = {}) => {
    const preventDefault = vi.fn();
    listener!({ preventDefault }, { type: "keyDown", key: "t", control: true, meta: false, shift: false, alt: false, ...over });
    return preventDefault;
  };
  return { tecla, shell };
}

it("forwards a browser shortcut to the shell and takes the key from the page", () => {
  const { tecla, shell } = montar();

  const preventDefault = tecla({ key: "t" });

  expect(shell.send).toHaveBeenCalledWith(SHORTCUT_CHANNEL, { id: "tab.new", argument: undefined });
  expect(preventDefault).toHaveBeenCalled();
});

it("sends the tab number along, for Ctrl+1 through Ctrl+8", () => {
  const { tecla, shell } = montar();

  tecla({ key: "3" });

  expect(shell.send).toHaveBeenCalledWith(SHORTCUT_CHANNEL, { id: "tab.byIndex", argument: 3 });
});

it("leaves the site's own keys alone", () => {
  // Esc fecha o dialogo da propria pagina; Ctrl+Shift+Z e refazer no Google
  // Docs; Ctrl+Shift+P e a paleta de comandos do GitHub. Roubar essas teclas
  // quebraria apps web — e antes desta mudanca nenhuma chegava a shell.
  const { tecla, shell } = montar();

  const esc = tecla({ key: "Escape", control: false });
  const refazer = tecla({ key: "z", control: true, shift: true });
  const paleta = tecla({ key: "p", control: true, shift: true });
  const buscaDoSite = tecla({ key: "k", control: true });

  expect(shell.send).not.toHaveBeenCalled();
  for (const preventDefault of [esc, refazer, paleta, buscaDoSite]) expect(preventDefault).not.toHaveBeenCalled();
});

it("does nothing for a key that is not a shortcut", () => {
  const { tecla, shell } = montar();

  const preventDefault = tecla({ key: "a", control: false });

  expect(shell.send).not.toHaveBeenCalled();
  expect(preventDefault).not.toHaveBeenCalled();
});

it("ignores input from a view that is not the active tab", () => {
  // Defesa em profundidade: uma view oculta que ainda tenha o foco do sistema
  // não deve disparar ações na aba que o usuário está vendo.
  const { tecla, shell } = montar({ ativa: false });

  tecla({ key: "t" });

  expect(shell.send).not.toHaveBeenCalled();
});

it("does not throw when the window is already gone", () => {
  // `require` lançaria "Window not found" dentro de um listener do processo
  // principal, o que vira diálogo de erro do Electron. Daí usar `get`.
  let listener: Listener | undefined;
  const source = { on: (_evento: "before-input-event", handler: Listener) => { listener = handler; } };
  forwardPageShortcuts(source, () => undefined);

  expect(() => listener!({ preventDefault: vi.fn() }, {
    type: "keyDown", key: "t", control: true, meta: false, shift: false, alt: false
  })).not.toThrow();
});

it("does not send to a destroyed shell", () => {
  const send = vi.fn();
  const { tecla } = montar({ shell: { isDestroyed: () => true, send } });

  const preventDefault = tecla({ key: "t" });

  expect(send).not.toHaveBeenCalled();
  expect(preventDefault).not.toHaveBeenCalled();
});

it("ignores key releases and unwanted auto-repeat", () => {
  const { tecla, shell } = montar();

  tecla({ key: "t", type: "keyUp" });
  tecla({ key: "w", isAutoRepeat: true });
  expect(shell.send).not.toHaveBeenCalled();

  // Andar entre abas pode repetir.
  tecla({ key: "Tab", isAutoRepeat: true });
  expect(shell.send).toHaveBeenCalledWith(SHORTCUT_CHANNEL, { id: "tab.next", argument: undefined });
});
