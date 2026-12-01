// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";
import { Toolbar } from "../../ui/browser-shell/components/toolbar.js";

function montar() {
  const actions = {
    onBack: vi.fn(), onForward: vi.fn(), onReload: vi.fn(), onHome: vi.fn(),
    onNavigate: vi.fn(), onToggleBookmark: vi.fn(), onOpenSecurity: vi.fn(),
    onOpenAi: vi.fn(), onOpenDownloads: vi.fn(), onOpenModules: vi.fn(),
    onOpenProfile: vi.fn(), onOpenMenu: vi.fn()
  };
  const toolbar = new Toolbar(actions);
  document.body.replaceChildren(toolbar.element);
  return { toolbar, actions };
}

/** Digitar de verdade: define o valor e avisa o campo, como o teclado faria. */
function digitar(toolbar: Toolbar, texto: string) {
  toolbar.omnibox.value = texto;
  toolbar.omnibox.dispatchEvent(new Event("input", { bubbles: true }));
}
const teclar = (toolbar: Toolbar, key: string) =>
  toolbar.omnibox.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
const abrir = (toolbar: Toolbar) =>
  toolbar.element.querySelector<HTMLButtonElement>(".moon-go-button")!.click();

// ---------------------------------------------------------------------------
// 1. O defeito original: render apagava o que estava sendo digitado.
// ---------------------------------------------------------------------------

it("keeps what the user is typing when an update arrives for the same tab", () => {
  // #render() roda a cada TabUpdate (titulo, favicon, loading assentando) e
  // sobrescrevia a barra sem condicao. Numa aba nova o valor escrito e "",
  // entao o endereco digitado era destruido e o Enter ia vazio.
  const { toolbar } = montar();
  toolbar.syncAddress("", "aba-1");

  digitar(toolbar, "https://example.com/");
  toolbar.syncAddress("", "aba-1"); // favicon/loading da MESMA aba, mesma URL

  expect(toolbar.omnibox.value).toBe("https://example.com/");
});

it("keeps the draft across repeated updates, not just the first", () => {
  // A marca de edicao nao pode ser consumida pela primeira atualizacao.
  const { toolbar } = montar();
  toolbar.syncAddress("", "aba-1");
  digitar(toolbar, "https://example.com/");

  toolbar.syncAddress("", "aba-1");
  toolbar.syncAddress("", "aba-1");
  toolbar.syncAddress("", "aba-1");

  expect(toolbar.omnibox.value).toBe("https://example.com/");
});

it("submits what the user typed, not an empty address", () => {
  const { toolbar, actions } = montar();
  toolbar.syncAddress("", "aba-1");

  digitar(toolbar, "https://example.com/");
  toolbar.syncAddress("", "aba-1");
  abrir(toolbar);

  expect(actions.onNavigate).toHaveBeenCalledWith("https://example.com/");
});

// ---------------------------------------------------------------------------
// 2. O lado oposto: a barra nao pode mentir sobre o endereco da pagina.
// ---------------------------------------------------------------------------

it("gives the bar back to the tab when the page really navigates", () => {
  // Rascunho abandonado NAO pode congelar a barra pelo resto da vida da aba.
  // Clicar num link muda a URL da aba: o rascunho esta velho e perde.
  const { toolbar } = montar();
  toolbar.syncAddress("https://inicio.example/", "aba-1");
  digitar(toolbar, "rascunho esquecido");

  toolbar.syncAddress("https://clicou-num-link.example/", "aba-1");

  expect(toolbar.omnibox.value).toBe("https://clicou-num-link.example/");
});

it("does not show a typed address over a page that redirected itself", () => {
  // Fronteira de confianca, a mesma do bloco A1/SEC01: se a pagina se
  // redireciona enquanto o usuario digita, a barra segue a pagina real.
  const { toolbar } = montar();
  toolbar.syncAddress("https://banco.example/", "aba-1");
  digitar(toolbar, "https://banco.example/pagar");

  toolbar.syncAddress("https://parecido.example/", "aba-1");

  expect(toolbar.omnibox.value).toBe("https://parecido.example/");
});

it("reverts the draft when the user presses Escape", () => {
  const { toolbar } = montar();
  toolbar.syncAddress("https://inicio.example/", "aba-1");
  digitar(toolbar, "desisti disso");

  teclar(toolbar, "Escape");

  expect(toolbar.omnibox.value).toBe("https://inicio.example/");
  // E depois do Esc a barra volta a seguir a aba normalmente.
  toolbar.syncAddress("https://inicio.example/", "aba-1");
  expect(toolbar.omnibox.value).toBe("https://inicio.example/");
});

// ---------------------------------------------------------------------------
// 3. Troca de aba.
// ---------------------------------------------------------------------------

it("replaces the address when the user switches to another tab", () => {
  const { toolbar } = montar();
  toolbar.syncAddress("", "aba-1");
  digitar(toolbar, "endereco a medio digitar");

  toolbar.syncAddress("https://outra.example/", "aba-2");

  expect(toolbar.omnibox.value).toBe("https://outra.example/");
});

it("never brings a draft back when the user returns to the first tab", () => {
  // A -> B -> A: o texto de A nao pode reaparecer, nem como valor nem como marca.
  const { toolbar } = montar();
  toolbar.syncAddress("https://a.example/", "aba-a");
  digitar(toolbar, "rascunho da aba A");

  toolbar.syncAddress("https://b.example/", "aba-b");
  toolbar.syncAddress("https://a.example/", "aba-a");

  expect(toolbar.omnibox.value).toBe("https://a.example/");
  // e uma atualizacao qualquer da aba A nao ressuscita o rascunho
  toolbar.syncAddress("https://a.example/", "aba-a");
  expect(toolbar.omnibox.value).toBe("https://a.example/");
});

it("handles having no active tab at all", () => {
  const { toolbar } = montar();
  toolbar.syncAddress("https://a.example/", "aba-a");
  digitar(toolbar, "rascunho");

  toolbar.syncAddress("", undefined);

  expect(toolbar.omnibox.value).toBe("");
});

// ---------------------------------------------------------------------------
// 4. Sincronia normal e fim da edicao.
// ---------------------------------------------------------------------------

it("follows a navigation the page itself started when nothing is being typed", () => {
  const { toolbar } = montar();
  toolbar.syncAddress("https://inicio.example/", "aba-1");

  toolbar.syncAddress("https://destino.example/", "aba-1");

  expect(toolbar.omnibox.value).toBe("https://destino.example/");
});

it("syncs again after the typed address is submitted", () => {
  // Enviado deixa de ser pendente. Aqui a URL confirmada e DIFERENTE do que foi
  // digitado ("example.com" -> "https://example.com/"), senao o teste passaria
  // mesmo que o envio nunca limpasse a marca.
  const { toolbar } = montar();
  toolbar.syncAddress("", "aba-1");
  digitar(toolbar, "example.com");
  abrir(toolbar);

  toolbar.syncAddress("https://example.com/", "aba-1");

  expect(toolbar.omnibox.value).toBe("https://example.com/");
});

it("clears the pending edit through every submit path", () => {
  // Tres gatilhos de envio existiam soltos no componente: Enter, botao e submit
  // do formulario. Todos passam pelo mesmo caminho, e todos limpam a marca.
  for (const enviar of [
    (t: Toolbar) => teclar(t, "Enter"),
    (t: Toolbar) => abrir(t),
    (t: Toolbar) => t.element.querySelector<HTMLFormElement>(".moon-address")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
  ]) {
    const { toolbar, actions } = montar();
    toolbar.syncAddress("", "aba-1");
    digitar(toolbar, "example.com");

    enviar(toolbar);
    expect(actions.onNavigate).toHaveBeenCalledWith("example.com");

    // marca limpa: uma atualizacao da MESMA URL ja consegue escrever
    toolbar.syncAddress("", "aba-1");
    expect(toolbar.omnibox.value).toBe("");
  }
});

it("stops treating the field as edited once it matches the tab again", () => {
  // Digitar e voltar ao texto identico a URL da aba nao e divergencia:
  // nao ha nada a proteger, e a barra nao deve congelar.
  const { toolbar } = montar();
  toolbar.syncAddress("https://inicio.example/", "aba-1");

  digitar(toolbar, "https://inicio.example/x");
  digitar(toolbar, "https://inicio.example/");
  toolbar.syncAddress("https://inicio.example/", "aba-1");

  expect(toolbar.omnibox.value).toBe("https://inicio.example/");
});

// ---------------------------------------------------------------------------
// Fiação com as sugestões (B3): a Toolbar continua dona das teclas e só
// consulta o controlador. Fecha a lacuna de teste que a revisão apontou.
// ---------------------------------------------------------------------------

function controladorFake(aberta: boolean, temDestaque: boolean) {
  return {
    isOpen: vi.fn(() => aberta),
    move: vi.fn(),
    activate: vi.fn(() => temDestaque),
    close: vi.fn()
  };
}

it("routes arrows to the suggestions only while the list is open", () => {
  const { toolbar } = montar();
  const sug = controladorFake(true, false);
  toolbar.attachSuggestions(sug);

  teclar(toolbar, "ArrowDown"); teclar(toolbar, "ArrowUp");
  expect(sug.move).toHaveBeenNthCalledWith(1, 1);
  expect(sug.move).toHaveBeenNthCalledWith(2, -1);

  sug.isOpen.mockReturnValue(false);
  teclar(toolbar, "ArrowDown");
  expect(sug.move).toHaveBeenCalledTimes(2); // com a lista fechada, não mexe
});

it("Enter with a highlighted suggestion activates it and does not submit the typed text", () => {
  const { toolbar, actions } = montar();
  const sug = controladorFake(true, true); // há destaque
  toolbar.attachSuggestions(sug);
  digitar(toolbar, "git");

  teclar(toolbar, "Enter");

  expect(sug.activate).toHaveBeenCalled();
  expect(actions.onNavigate).not.toHaveBeenCalled(); // a sugestão venceu
});

it("Enter with no highlight falls through to navigating the typed text", () => {
  const { toolbar, actions } = montar();
  const sug = controladorFake(true, false); // sem destaque
  toolbar.attachSuggestions(sug);
  digitar(toolbar, "exemplo.com");

  teclar(toolbar, "Enter");

  expect(actions.onNavigate).toHaveBeenCalledWith("exemplo.com");
});

it("Escape closes the list first, and only reverts the draft on a second press", () => {
  const { toolbar } = montar();
  const sug = controladorFake(true, false);
  toolbar.attachSuggestions(sug);
  toolbar.syncAddress("https://aba.example/", "aba-1");
  digitar(toolbar, "rascunho");

  teclar(toolbar, "Escape"); // só fecha a lista
  expect(sug.close).toHaveBeenCalled();
  expect(toolbar.omnibox.value).toBe("rascunho");

  sug.isOpen.mockReturnValue(false);
  teclar(toolbar, "Escape"); // agora reverte
  expect(toolbar.omnibox.value).toBe("https://aba.example/");
});

it("notifySubmitted ends the edit so syncAddress can write the destination URL", () => {
  // Caminho do clique numa sugestão: a shell chama notifySubmitted.
  const { toolbar } = montar();
  toolbar.syncAddress("", "aba-1");
  digitar(toolbar, "git");

  toolbar.notifySubmitted();
  toolbar.syncAddress("https://github.com/", "aba-1");

  expect(toolbar.omnibox.value).toBe("https://github.com/");
});

it("relays omnibox input to the shell for suggestion refresh", () => {
  const onOmniboxInput = vi.fn();
  const toolbar = new Toolbar({
    onBack: vi.fn(), onForward: vi.fn(), onReload: vi.fn(), onHome: vi.fn(),
    onNavigate: vi.fn(), onToggleBookmark: vi.fn(), onOpenSecurity: vi.fn(),
    onOpenAi: vi.fn(), onOpenDownloads: vi.fn(), onOpenModules: vi.fn(),
    onOpenProfile: vi.fn(), onOpenMenu: vi.fn(), onOmniboxInput
  });
  document.body.replaceChildren(toolbar.element);
  digitar(toolbar, "abc");
  expect(onOmniboxInput).toHaveBeenCalledWith("abc");
});
