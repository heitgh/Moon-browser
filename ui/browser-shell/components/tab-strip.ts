import { builtinSiteIcon } from "../site-icons.js";
import type { Tab } from "../contracts.js";
import { button, element, icon } from "../dom.js";

export interface TabStripActions {
  readonly onActivate: (tabId: string) => void;
  readonly onClose: (tabId: string) => void;
}

/** De onde o foco do teclado precisa voltar depois que render() troca os filhos. */
interface FocusAnchor {
  readonly tabId: string;
  readonly onClose: boolean;
}

export class TabStrip {
  readonly element = element("div", "moon-tabs-list");

  #activeTabId: string | undefined;

  constructor(readonly actions: TabStripActions) {
    // A faixa é uma lista de abas: o teclado entra uma vez e as setas andam
    // entre elas, em vez de o Tab parar em cada aba e em cada botão de fechar.
    this.element.setAttribute("role", "tablist");
    this.element.setAttribute("aria-label", "Abas abertas");

    this.element.addEventListener("wheel", event => {
      const strip = this.element;
      if (event.ctrlKey || event.metaKey || event.deltaX || !event.deltaY ||
          strip.scrollHeight > strip.clientHeight || strip.scrollWidth <= strip.clientWidth) return;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? strip.clientWidth : 1;
      strip.scrollLeft += event.deltaY * unit;
      event.preventDefault();
    }, { passive: false });
  }

  render(tabs: readonly Tab[], activeTabId: string | undefined, favicons: ReadonlyMap<string, string> = new Map()): void {
    const { scrollLeft, scrollTop } = this.element;
    const anchor = this.#focusAnchor();
    const trailingButton = this.element.querySelector(".moon-add-tab");
    const children: Element[] = [];
    let activeButton: HTMLElement | undefined;
    for (const tab of tabs) {
      const label = `${tab.title || "Nova aba"}${tab.suspended ? " · suspensa" : ""}`;
      const isActive = tab.id === activeTabId;

      // Contêiner não interativo: ele carrega um botão de fechar, e controle
      // interativo dentro de controle interativo é HTML inválido — o navegador
      // fecha o externo e o interno fica inalcançável pelo teclado.
      const tabButton = element("div", `moon-tab${isActive ? " is-active" : ""}`);
      tabButton.dataset.tabId = tab.id;
      tabButton.setAttribute("role", "tab");
      tabButton.setAttribute("aria-selected", String(isActive));
      tabButton.setAttribute("aria-label", label);
      tabButton.title = label;
      tabButton.tabIndex = isActive ? 0 : -1;

      const favicon = element("span", `moon-tab-favicon${tab.loading ? " is-loading" : ""}`);
      const faviconData = builtinSiteIcon(tab.url) ?? favicons.get(tab.id);
      if (faviconData) { const image = document.createElement("img"); image.src = faviconData; image.alt = ""; image.draggable = false; image.addEventListener("error", () => favicon.replaceChildren(icon("globe")), { once: true }); favicon.append(image); }
      else favicon.append(icon(tab.url === "moon://newtab" ? "moon" : "globe"));

      const close = button("moon-tab-close", `Fechar ${tab.title || "aba"}`, "close");
      // Fora da ordem de tabulação: a faixa tem um único ponto de entrada, e
      // fechar pelo teclado é a tecla Delete sobre a aba.
      close.tabIndex = -1;
      close.addEventListener("click", event => {
        event.stopPropagation();
        this.actions.onClose(tab.id);
      });

      tabButton.append(favicon, element("span", "moon-tab-title", label), close);
      tabButton.addEventListener("click", () => this.actions.onActivate(tab.id));
      tabButton.addEventListener("keydown", event => this.#key(event, tab.id));
      children.push(tabButton);
      if (isActive) activeButton = tabButton;
    }
    if (trailingButton) children.push(trailingButton);
    this.element.replaceChildren(...children);
    this.element.scrollLeft = scrollLeft;
    this.element.scrollTop = scrollTop;
    this.#restoreFocus(anchor, activeTabId);
    if (activeButton && this.#activeTabId !== activeTabId) {
      const target = activeButton.nextElementSibling === trailingButton && trailingButton ? trailingButton : activeButton;
      const viewport = this.element.getBoundingClientRect();
      const bounds = target.getBoundingClientRect();
      if (bounds.left < viewport.left) this.element.scrollLeft += bounds.left - viewport.left;
      if (bounds.right > viewport.right) this.element.scrollLeft += bounds.right - viewport.right;
      if (bounds.top < viewport.top) this.element.scrollTop += bounds.top - viewport.top;
      if (bounds.bottom > viewport.bottom) this.element.scrollTop += bounds.bottom - viewport.bottom;
    }
    this.#activeTabId = activeTabId;
  }

  #tabNodes(): HTMLElement[] {
    return [...this.element.querySelectorAll<HTMLElement>(".moon-tab")];
  }

  #key(event: KeyboardEvent, tabId: string): void {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      this.actions.onActivate(tabId);
      return;
    }
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      this.actions.onClose(tabId);
      return;
    }
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1
      : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1
      : 0;
    if (!step) return;
    const nodes = this.#tabNodes();
    const current = nodes.findIndex(node => node.dataset.tabId === tabId);
    if (current < 0 || nodes.length < 2) return;
    event.preventDefault();
    // Move só o foco, não a aba ativa: trocar de aba a cada seta recarregaria
    // páginas sem o usuário pedir.
    const next = nodes[(current + step + nodes.length) % nodes.length]!;
    for (const node of nodes) node.tabIndex = node === next ? 0 : -1;
    next.focus();
  }

  #focusAnchor(): FocusAnchor | undefined {
    const focused = document.activeElement as HTMLElement | null;
    if (!focused || !this.element.contains(focused)) return undefined;
    const host = focused.closest<HTMLElement>(".moon-tab");
    const tabId = host?.dataset.tabId;
    if (!tabId) return undefined;
    return { tabId, onClose: focused.classList.contains("moon-tab-close") };
  }

  #restoreFocus(anchor: FocusAnchor | undefined, activeTabId: string | undefined): void {
    if (!anchor) return;
    const nodes = this.#tabNodes();
    const host = nodes.find(node => node.dataset.tabId === anchor.tabId)
      // A aba que tinha o foco foi fechada: o teclado vai para a aba ativa, não
      // para o início da página.
      ?? nodes.find(node => node.dataset.tabId === activeTabId);
    if (!host) return;
    for (const node of nodes) node.tabIndex = node === host ? 0 : -1;
    const target = anchor.onClose ? host.querySelector<HTMLElement>(".moon-tab-close") ?? host : host;
    target.focus();
  }
}
