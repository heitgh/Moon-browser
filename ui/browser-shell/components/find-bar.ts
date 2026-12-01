import type { FindInPageResult } from "../contracts.js";
import { button, element } from "../dom.js";
import { FIND_TEXT_MAX_LENGTH } from "../../../packages/ipc/find-in-page-contract.js";

export interface FindBarActions {
  /** Chamado a cada mudança de texto e ao pedir ocorrência seguinte/anterior.
   *  `findNext` é false quando o texto mudou (recomeça) e true ao navegar. */
  readonly search: (text: string, options: { forward: boolean; findNext: boolean }) => void;
  /** Fechar a barra: para a busca no processo principal. */
  readonly close: () => void;
}

/** Barra de "Buscar na página": só apresentação, sem IPC e sem conhecer abas. */
export class FindBar {
  readonly element: HTMLElement = element("div", "moon-find-bar");
  readonly #actions: FindBarActions;
  readonly #input = element("input", "moon-find-input");
  readonly #count = element("span", "moon-find-count");
  readonly #previous = button("moon-icon-button moon-find-previous", "Ocorrência anterior", "back");
  readonly #next = button("moon-icon-button moon-find-next", "Ocorrência seguinte", "forward");
  readonly #closeButton = button("moon-icon-button moon-find-close", "Fechar", "close");

  constructor(actions: FindBarActions) {
    this.#actions = actions;
    this.element.hidden = true;
    this.element.setAttribute("role", "search");
    this.element.setAttribute("aria-label", "Buscar na página");

    this.#input.type = "search";
    this.#input.placeholder = "Buscar na página";
    this.#input.setAttribute("aria-label", "Texto a buscar na página");
    this.#input.autocomplete = "off";
    this.#input.spellcheck = false;
    // O contrato do IPC recusa texto acima do limite: o campo nem deixa chegar lá.
    this.#input.maxLength = FIND_TEXT_MAX_LENGTH;

    this.#count.setAttribute("aria-live", "polite");
    this.#previous.disabled = true;
    this.#next.disabled = true;

    this.element.append(this.#input, this.#count, this.#previous, this.#next, this.#closeButton);

    this.#input.addEventListener("input", () => this.#onInput());
    this.#input.addEventListener("keydown", event => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      this.#navigate(!event.shiftKey);
    });
    // Escape vale no campo e em qualquer botão: o evento sobe até o contêiner.
    this.element.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      this.close();
    });
    this.#previous.addEventListener("click", () => this.#navigate(false));
    this.#next.addEventListener("click", () => this.#navigate(true));
    this.#closeButton.addEventListener("click", () => this.close());
  }

  /** Abre (se preciso), foca e seleciona o texto existente. */
  open(): void {
    this.element.hidden = false;
    this.#input.focus();
    this.#input.select();
  }

  /** Fecha, limpa a contagem e chama actions.close() apenas se estava aberta. */
  close(): void {
    if (!this.isOpen) return;
    this.element.hidden = true;
    this.render(null);
    this.#actions.close();
  }

  get isOpen(): boolean {
    return !this.element.hidden;
  }

  /** Mostra o resultado vindo do processo principal. */
  render(result: FindInPageResult | null): void {
    const hasText = this.#input.value.trim() !== "";
    let label = "";
    if (result && hasText) {
      // O Chromium conta de forma incremental e reporta ordinal 0 antes de fixar a
      // ocorrência ativa: nesse intervalo mostramos o total, nunca "0 de N".
      if (result.matches === 0) label = "Nenhum resultado";
      else if (result.activeMatch > 0) label = `${result.activeMatch} de ${result.matches}`;
      else label = result.matches === 1 ? "1 resultado" : `${result.matches} resultados`;
    }
    // textContent: o texto do usuário nunca é interpretado como HTML.
    this.#count.textContent = label;
    const hasMatches = Boolean(result) && hasText && (result?.matches ?? 0) > 0;
    this.#previous.disabled = !hasMatches;
    this.#next.disabled = !hasMatches;
  }

  #onInput(): void {
    const text = this.#input.value;
    if (text.trim() === "") {
      this.render(null);
      this.#actions.close();
      return;
    }
    this.#actions.search(text, { forward: true, findNext: false });
  }

  #navigate(forward: boolean): void {
    const text = this.#input.value;
    if (text.trim() === "") return;
    this.#actions.search(text, { forward, findNext: true });
  }
}
