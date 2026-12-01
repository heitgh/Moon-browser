// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";
import { CommandCenter, type CommandCenterItem } from "../../ui/command-center/command-center.js";

const itens: readonly CommandCenterItem[] = [
  { id: "um", kind: "command", title: "Abrir downloads", icon: "download", action: vi.fn() },
  { id: "dois", kind: "tab", title: "Aba de exemplo", icon: "globe", action: vi.fn() }
];

function montar() {
  document.body.replaceChildren();
  const anterior = document.createElement("button");
  anterior.textContent = "quem tinha o foco";
  document.body.append(anterior);
  anterior.focus();

  const onClose = vi.fn();
  const central = new CommandCenter({ items: () => itens, onClose });
  document.body.append(central.element);
  return { central, onClose, anterior };
}

const campo = (central: CommandCenter) => central.element.querySelector<HTMLInputElement>(".moon-command-input")!;
const linhas = (central: CommandCenter) => [...central.element.querySelectorAll<HTMLElement>(".moon-command-result")];

it("keeps the result rows out of the tab order, as the combobox pattern requires", () => {
  // O padrao e aria-activedescendant: a selecao anda pelas setas e o foco fica
  // no campo. Linhas focaveis duplicariam a navegacao e furariam o modal.
  const { central } = montar();
  expect(linhas(central)).toHaveLength(2);
  expect(linhas(central).map(n => n.tabIndex)).toEqual([-1, -1]);
  expect(campo(central).getAttribute("aria-activedescendant")).toBe("moon-command-0");
});

it("intercepts Tab so the keyboard cannot walk out of the dialog", () => {
  // O dialogo e aria-modal: enquanto esta aberto, Tab nao pode alcancar a pagina
  // atras dele. Como o campo e o unico ponto de tabulacao, o trap e manter o foco
  // nele e impedir o comportamento padrao do navegador.
  const { central } = montar();
  const entrada = campo(central);
  entrada.focus();

  for (const shiftKey of [false, true]) {
    const evento = new KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true });
    entrada.dispatchEvent(evento);
    expect(evento.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(entrada);
  }
});

it("gives the keyboard back to whoever had it when the dialog closes", () => {
  const { central, anterior, onClose } = montar();
  campo(central).focus();
  expect(document.activeElement).not.toBe(anterior);

  central.close();

  expect(document.activeElement).toBe(anterior);
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("closes on Escape and still returns the keyboard", () => {
  const { central, anterior } = montar();
  campo(central).focus();
  central.element.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  expect(document.activeElement).toBe(anterior);
});

it("survives a previous owner that left the page", () => {
  const { central, anterior } = montar();
  campo(central).focus();
  anterior.remove();
  expect(() => central.close()).not.toThrow();
});
