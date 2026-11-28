// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";
import { TabStrip } from "../../ui/browser-shell/components/tab-strip.js";
import type { Tab } from "../../ui/browser-shell/contracts.js";

const tab = (id: string, active = false): Tab => ({
  id, url: `https://example.org/${id}`, title: `Aba ${id}`, active, loading: false, private: false
});

function montar(tabs: readonly Tab[], ativa: string | undefined) {
  const actions = { onActivate: vi.fn(), onClose: vi.fn() };
  const strip = new TabStrip(actions);
  document.body.replaceChildren(strip.element);
  strip.render(tabs, ativa);
  return { strip, actions };
}

const abas = (strip: TabStrip) => [...strip.element.querySelectorAll<HTMLElement>(".moon-tab")];

it("never nests one interactive control inside another", () => {
  // <button> dentro de <button> e HTML invalido: o navegador fecha o botao
  // externo e o controle interno fica fora do alcance do teclado.
  const { strip } = montar([tab("a", true), tab("b")], "a");
  expect(strip.element.querySelector("button button")).toBeNull();
  expect(strip.element.querySelector(".moon-tab")!.tagName).not.toBe("BUTTON");
  expect(strip.element.querySelectorAll(".moon-tab-close")).toHaveLength(2);
});

it("exposes the strip as a tab list with the active tab selected", () => {
  const { strip } = montar([tab("a", true), tab("b")], "a");
  expect(strip.element.getAttribute("role")).toBe("tablist");
  const [primeira, segunda] = abas(strip);
  expect(primeira!.getAttribute("role")).toBe("tab");
  expect(primeira!.getAttribute("aria-selected")).toBe("true");
  expect(segunda!.getAttribute("aria-selected")).toBe("false");
});

it("keeps a single tab stop in the strip, on the active tab", () => {
  // Tabulacao roving: o teclado entra na faixa uma vez e as setas andam entre abas,
  // em vez de o Tab passar por todas as abas e por todos os botoes de fechar.
  const { strip } = montar([tab("a"), tab("b", true), tab("c")], "b");
  expect(abas(strip).map(n => n.tabIndex)).toEqual([-1, 0, -1]);
  expect([...strip.element.querySelectorAll<HTMLElement>(".moon-tab-close")].map(n => n.tabIndex)).toEqual([-1, -1, -1]);
});

it("activates with Enter and with Space", () => {
  const { strip, actions } = montar([tab("a", true), tab("b")], "a");
  abas(strip)[1]!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  expect(actions.onActivate).toHaveBeenLastCalledWith("b");
  abas(strip)[1]!.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
  expect(actions.onActivate).toHaveBeenCalledTimes(2);
});

it("closes the focused tab with Delete without activating it", () => {
  const { strip, actions } = montar([tab("a", true), tab("b")], "a");
  abas(strip)[1]!.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));
  expect(actions.onClose).toHaveBeenCalledExactlyOnceWith("b");
  expect(actions.onActivate).not.toHaveBeenCalled();
});

it("walks between tabs with the arrow keys, wrapping around", () => {
  const { strip } = montar([tab("a", true), tab("b"), tab("c")], "a");
  const lista = abas(strip);
  lista[0]!.focus();
  lista[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  expect(document.activeElement).toBe(lista[1]);
  lista[1]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
  expect(document.activeElement).toBe(lista[0]);
  lista[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
  expect(document.activeElement).toBe(lista[2]);
});

it("closes by pointer without also activating the tab", () => {
  const { strip, actions } = montar([tab("a", true), tab("b")], "a");
  strip.element.querySelectorAll<HTMLButtonElement>(".moon-tab-close")[1]!.click();
  expect(actions.onClose).toHaveBeenCalledExactlyOnceWith("b");
  expect(actions.onActivate).not.toHaveBeenCalled();
});

it("keeps the keyboard where it was across a re-render", () => {
  // render() troca todos os filhos: sem restaurar o foco, qualquer atualizacao de
  // titulo ou favicon joga o teclado de volta para o inicio da pagina.
  const { strip } = montar([tab("a", true), tab("b"), tab("c")], "a");
  abas(strip)[2]!.focus();
  expect(document.activeElement).toBe(abas(strip)[2]);

  strip.render([tab("a", true), tab("b"), { ...tab("c"), title: "Aba c renomeada" }], "a");

  expect(document.activeElement).toBe(abas(strip)[2]);
  expect((document.activeElement as HTMLElement).getAttribute("aria-label")).toContain("renomeada");
});

it("does not steal the keyboard when focus was elsewhere", () => {
  const { strip } = montar([tab("a", true), tab("b")], "a");
  const fora = document.createElement("button");
  document.body.append(fora);
  fora.focus();

  strip.render([tab("a", true), tab("b")], "a");

  expect(document.activeElement).toBe(fora);
});
