// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";
import { OmniboxSuggestions } from "../../ui/browser-shell/components/omnibox-suggestions.js";
import type { OmniboxSuggestion } from "../../packages/omnibox/suggestions.js";

const itens: OmniboxSuggestion[] = [
  { kind: "search", title: "gatos", subtitle: "Buscar no DuckDuckGo", value: "gatos" },
  { kind: "bookmark", title: "GitHub", subtitle: "https://github.com/", value: "https://github.com/" },
  { kind: "command", title: "Abrir downloads", subtitle: "Comando", commandId: "cmd:downloads" }
];

function montar() {
  const input = document.createElement("input");
  document.body.replaceChildren(input);
  const onActivate = vi.fn();
  const onDismiss = vi.fn();
  const lista = new OmniboxSuggestions(input, { onActivate, onDismiss });
  document.body.append(lista.element);
  return { input, lista, onActivate, onDismiss };
}

const linhas = (lista: OmniboxSuggestions) => [...lista.element.querySelectorAll<HTMLElement>(".moon-omnibox-suggestion")];

it("starts hidden and marks the input as a combobox", () => {
  const { input, lista } = montar();
  expect(lista.isOpen).toBe(false);
  expect(input.getAttribute("role")).toBe("combobox");
  expect(input.getAttribute("aria-expanded")).toBe("false");
});

it("opens with a listbox of options and nothing selected", () => {
  const { input, lista } = montar();
  lista.open(itens);
  expect(lista.isOpen).toBe(true);
  expect(lista.element.getAttribute("role")).toBe("listbox");
  expect(linhas(lista)).toHaveLength(3);
  expect(lista.activeSuggestion()).toBeUndefined();
  expect(input.getAttribute("aria-expanded")).toBe("true");
  expect(input.getAttribute("aria-activedescendant")).toBeNull();
});

it("opening with no items keeps it closed", () => {
  const { lista } = montar();
  lista.open([]);
  expect(lista.isOpen).toBe(false);
});

it("arrows move the highlight and point aria-activedescendant at it", () => {
  const { input, lista } = montar();
  lista.open(itens);

  lista.move(1);
  expect(lista.activeSuggestion()?.title).toBe("gatos");
  expect(input.getAttribute("aria-activedescendant")).toBe("moon-omnibox-suggestion-0");
  expect(linhas(lista)[0]!.getAttribute("aria-selected")).toBe("true");

  lista.move(1);
  expect(lista.activeSuggestion()?.title).toBe("GitHub");
});

it("wraps from the last item back to no-selection, so the user can leave the list", () => {
  const { input, lista } = montar();
  lista.open(itens);
  lista.move(-1); // sobe a partir de "nada" → ultimo
  expect(lista.activeSuggestion()?.kind).toBe("command");
  lista.move(1); // do ultimo, desce e volta a "nada"
  expect(lista.activeSuggestion()).toBeUndefined();
  expect(input.getAttribute("aria-activedescendant")).toBeNull();
});

it("activates a suggestion on mousedown without stealing focus from the input", () => {
  const { lista, onActivate } = montar();
  lista.open(itens);
  const evento = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
  linhas(lista)[1]!.dispatchEvent(evento);
  expect(onActivate).toHaveBeenCalledWith(expect.objectContaining({ title: "GitHub" }));
  expect(evento.defaultPrevented).toBe(true); // nao tira o foco do campo
});

it("close resets the state and the input ARIA", () => {
  const { input, lista } = montar();
  lista.open(itens);
  lista.move(1);
  lista.close();
  expect(lista.isOpen).toBe(false);
  expect(linhas(lista)).toHaveLength(0);
  expect(input.getAttribute("aria-expanded")).toBe("false");
  expect(input.getAttribute("aria-activedescendant")).toBeNull();
  expect(lista.activeSuggestion()).toBeUndefined();
});

it("never writes into the input — the user's text is untouched", () => {
  // A regra do bloco da omnibox: so `syncAddress` escreve no campo. Andar pelas
  // sugestoes nao pode mexer no valor digitado.
  const { input, lista } = montar();
  input.value = "git";
  lista.open(itens);
  lista.move(1);
  lista.move(1);
  expect(input.value).toBe("git");
});
