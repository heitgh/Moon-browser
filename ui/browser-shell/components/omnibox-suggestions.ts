import { element } from "../dom.js";
import type { OmniboxSuggestion } from "../../../packages/omnibox/suggestions.js";

/**
 * Lista de sugestões abaixo da barra de endereço (B3).
 *
 * O campo mantém o foco; as linhas são percorridas por `aria-activedescendant`,
 * o mesmo padrão da Central de comandos (e o que o bloco de teclado/foco deixou
 * como regra). O componente **não escreve** na omnibox: digitar continua sendo
 * do usuário, e escolher uma sugestão chama `onActivate`, que navega pelo mesmo
 * caminho do Enter. Isso preserva `syncAddress` como único escritor do campo.
 *
 * `selected` começa em -1: nada destacado. Enter sem destaque faz a ação do que
 * foi digitado (a shell cuida disso); as setas é que entram na lista.
 */
export interface OmniboxSuggestionsActions {
  readonly onActivate: (suggestion: OmniboxSuggestion) => void;
  /** Fechar e devolver o controle à digitação (Esc, ou clique fora). */
  readonly onDismiss?: () => void;
}

export class OmniboxSuggestions {
  readonly element = element("ul", "moon-omnibox-suggestions");
  #items: readonly OmniboxSuggestion[] = [];
  #selected = -1;

  constructor(private readonly input: HTMLInputElement, private readonly actions: OmniboxSuggestionsActions) {
    this.element.id = "moon-omnibox-suggestions";
    this.element.setAttribute("role", "listbox");
    this.element.hidden = true;
    this.input.setAttribute("role", "combobox");
    this.input.setAttribute("aria-autocomplete", "list");
    this.input.setAttribute("aria-controls", this.element.id);
    this.input.setAttribute("aria-expanded", "false");
    // Clique numa sugestão: mousedown, não click — click viria depois do blur
    // do campo, que já teria fechado a lista.
    this.element.addEventListener("mousedown", event => {
      const row = (event.target as HTMLElement).closest<HTMLElement>(".moon-omnibox-suggestion");
      if (!row) return;
      event.preventDefault(); // não tira o foco do campo
      const index = Number(row.dataset.index);
      const suggestion = this.#items[index];
      if (suggestion) this.actions.onActivate(suggestion);
    });
  }

  get isOpen(): boolean {
    return !this.element.hidden;
  }

  /** A sugestão destacada, ou nada se o usuário não entrou na lista. */
  activeSuggestion(): OmniboxSuggestion | undefined {
    return this.#selected >= 0 ? this.#items[this.#selected] : undefined;
  }

  open(items: readonly OmniboxSuggestion[]): void {
    this.#items = items;
    this.#selected = -1;
    if (!items.length) return this.close();
    this.element.hidden = false;
    this.input.setAttribute("aria-expanded", "true");
    this.#render();
  }

  close(): void {
    if (this.element.hidden) return;
    this.#items = [];
    this.#selected = -1;
    this.element.hidden = true;
    this.element.replaceChildren();
    this.input.setAttribute("aria-expanded", "false");
    this.input.removeAttribute("aria-activedescendant");
  }

  /** Seta para baixo (+1) ou para cima (-1), circular, incluindo o estado "nada". */
  move(delta: 1 | -1): void {
    if (!this.isOpen) return;
    const n = this.#items.length;
    // -1 (nada) → 0 … n-1 → -1 de novo, para o usuário poder sair da lista.
    this.#selected = this.#selected + delta;
    if (this.#selected < -1) this.#selected = n - 1;
    else if (this.#selected >= n) this.#selected = -1;
    this.#syncSelection();
  }

  #render(): void {
    this.element.replaceChildren();
    this.#items.forEach((item, index) => {
      const row = element("li", "moon-omnibox-suggestion");
      row.id = `moon-omnibox-suggestion-${index}`;
      row.dataset.index = String(index);
      row.setAttribute("role", "option");
      row.setAttribute("aria-selected", "false");
      const title = element("span", "moon-omnibox-suggestion-title", item.title);
      row.append(title);
      if (item.subtitle) row.append(element("span", "moon-omnibox-suggestion-subtitle", item.subtitle));
      this.element.append(row);
    });
    this.#syncSelection();
  }

  #syncSelection(): void {
    const rows = this.element.querySelectorAll<HTMLElement>(".moon-omnibox-suggestion");
    rows.forEach((row, index) => row.setAttribute("aria-selected", index === this.#selected ? "true" : "false"));
    if (this.#selected >= 0) {
      this.input.setAttribute("aria-activedescendant", `moon-omnibox-suggestion-${this.#selected}`);
      rows[this.#selected]?.scrollIntoView({ block: "nearest" });
    } else {
      this.input.removeAttribute("aria-activedescendant");
    }
  }
}
