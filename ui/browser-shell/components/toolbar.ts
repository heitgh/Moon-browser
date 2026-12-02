import { button, element } from "../dom.js";
import type { LayoutSettings } from "../../customization/customization-schema.js";

export interface ToolbarActions {
  readonly onBack: () => void;
  readonly onForward: () => void;
  readonly onReload: () => void;
  readonly onHome: () => void;
  readonly onNavigate: (value: string) => void;
  readonly onToggleBookmark: () => void;
  readonly onOpenSecurity: () => void;
  readonly onOpenAi: () => void;
  readonly onOpenDownloads: () => void;
  readonly onOpenModules: () => void;
  readonly onOpenProfile: () => void;
  readonly onOpenMenu: () => void;
  /** Texto mudou na omnibox, para a shell recalcular as sugestões (B3). */
  readonly onOmniboxInput?: (value: string) => void;
}

/**
 * A shell implementa isto e entrega à Toolbar com `attachSuggestions`. A
 * Toolbar continua dona das teclas da omnibox (foi a regra do bloco de
 * edição), e só consulta o controlador antes de navegar.
 */
export interface OmniboxSuggestionController {
  isOpen(): boolean;
  move(delta: 1 | -1): void;
  /** Ativa a sugestão destacada; devolve true se havia uma e ela agiu. */
  activate(): boolean;
  close(): void;
}

export class Toolbar {
  readonly element = element("div", "moon-toolbar-v2");
  readonly omnibox = element("input", "moon-omnibox");
  readonly back = button("moon-nav-button", "Voltar", "back");
  readonly forward = button("moon-nav-button", "Avançar", "forward");
  readonly reload = button("moon-nav-button", "Recarregar", "reload");
  readonly home = button("moon-nav-button", "Página inicial pela toolbar", "home");
  readonly bookmark = button("moon-nav-button moon-bookmark-button", "Adicionar aos favoritos", "star");
  readonly securityPill = button("moon-security-pill", "Proteção e AdBlock", "shield");
  // Rótulo antes do primeiro status chegar. Não diz "carregando": na subida o
  // motor pode estar só ocioso, esperando a primeira navegação.
  readonly securityText = element("span", "moon-security-text", "AdBlock");
  readonly downloads = button("moon-nav-button", "Abrir downloads pela toolbar", "download");
  readonly modules = button("moon-nav-button", "Abrir módulos pela toolbar", "plugin");
  readonly profile = button("moon-nav-button", "Gerenciar perfis", "moon");
  readonly menu = button("moon-nav-button", "Abrir menu do Moon", "settings");
  readonly ai = button("moon-ai-button", "Abrir Moon AI", "sparkles");
  readonly address = element("form", "moon-address");
  readonly spacer = element("span", "moon-toolbar-spacer");
  readonly accessories = element("div", "moon-lab-toolbar-slot");
  /** Aba que a barra de endereço está mostrando, para detectar troca de aba. */
  #addressTabId: string | undefined;
  /** Última URL que a aba informou, para detectar navegação de verdade. */
  #addressSynced = "";
  /** Há texto digitado e ainda não enviado? Enquanto houver, render não pisa nele. */
  #addressEdited = false;
  #suggestions: OmniboxSuggestionController | undefined;

  /** Liga a lista de sugestões da omnibox (B3). Opcional: sem ela, nada muda. */
  attachSuggestions(controller: OmniboxSuggestionController): void {
    this.#suggestions = controller;
  }

  constructor(readonly actions: ToolbarActions, readonly features: { readonly ai: boolean; readonly modules: boolean } = { ai: false, modules: false }) {
    this.back.addEventListener("click", actions.onBack);
    this.forward.addEventListener("click", actions.onForward);
    this.reload.addEventListener("click", actions.onReload);
    this.home.addEventListener("click", actions.onHome);
    this.bookmark.addEventListener("click", actions.onToggleBookmark);
    this.securityPill.append(this.securityText);
    this.securityPill.addEventListener("click", actions.onOpenSecurity);

    this.omnibox.type = "text";
    this.omnibox.autocomplete = "off";
    this.omnibox.spellcheck = false;
    this.omnibox.placeholder = "Pesquise ou digite um endereço";
    // Voltar ao texto idêntico ao da aba não é edição: não há divergência a proteger.
    this.omnibox.addEventListener("input", () => {
      this.#addressEdited = this.omnibox.value !== this.#addressSynced;
      this.actions.onOmniboxInput?.(this.omnibox.value);
    });
    this.omnibox.addEventListener("keydown", event => {
      if (event.isComposing) return;
      const sug = this.#suggestions;
      // Setas entram na lista de sugestões, sem tocar no texto digitado.
      if (sug?.isOpen() && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
        event.preventDefault(); sug.move(event.key === "ArrowDown" ? 1 : -1); return;
      }
      // Esc: primeiro fecha as sugestões; só depois desiste do rascunho.
      if (event.key === "Escape") {
        if (sug?.isOpen()) { event.preventDefault(); sug.close(); return; }
        event.preventDefault(); this.#revertAddress(); return;
      }
      if (event.key !== "Enter") return;
      event.preventDefault();
      // Uma sugestão destacada vence; sem destaque, navega o que foi digitado.
      if (sug?.activate()) return;
      this.#submitAddress();
    });
    // Perder o foco fecha a lista; o clique numa sugestão usa mousedown com
    // preventDefault, então não dispara este blur.
    this.omnibox.addEventListener("blur", () => this.#suggestions?.close());
    const go = button("moon-go-button", "Abrir endereço", "chevron");
    go.addEventListener("click", () => this.#submitAddress());
    this.address.append(this.securityPill, this.omnibox, go);
    this.address.addEventListener("submit", event => {
      event.preventDefault();
      this.#submitAddress();
    });

    this.ai.append(element("span", "", "Moon AI"));
    this.ai.addEventListener("click", actions.onOpenAi);
    this.downloads.addEventListener("click", actions.onOpenDownloads);
    this.modules.addEventListener("click", actions.onOpenModules);
    this.profile.addEventListener("click", actions.onOpenProfile);
    this.menu.addEventListener("click", actions.onOpenMenu);
    this.element.append(this.back, this.forward, this.reload, this.address, this.bookmark, this.ai);
  }

  applyLayout(layout: LayoutSettings): void {
    const nodes = {
      back: this.back, forward: this.forward, reload: this.reload, home: this.home, omnibox: this.address,
      bookmark: this.bookmark, downloads: this.downloads, modules: this.modules, ai: this.ai,
      profile: this.profile, menu: this.menu, spacer: this.spacer
    } as const;
    const ordered: HTMLElement[] = [];
    for (const item of layout.toolbar.items) { const node = nodes[item.id]; const available = item.id === "ai" ? this.features.ai : item.id === "modules" ? this.features.modules : true; node.hidden = !item.visible || !available; ordered.push(node); }
    this.element.replaceChildren(...ordered, this.accessories);
    this.element.classList.toggle("is-auto-hide", layout.toolbar.autoHide);
  }

  /**
   * Enviado deixa de ser pendente: a barra volta a seguir a aba, senão ficaria
   * congelada no texto antigo para sempre.
   */
  #submitAddress(): void {
    this.#addressEdited = false;
    this.#suggestions?.close();
    this.actions.onNavigate(this.omnibox.value);
  }

  /**
   * A shell avisa que algo foi enviado por um caminho que não passa por
   * `#submitAddress` (escolher uma sugestão com o mouse ou com Enter): encerra a
   * edição para que `syncAddress` volte a escrever a URL da aba de destino.
   */
  notifySubmitted(): void {
    this.#addressEdited = false;
  }

  /** Desiste do rascunho: a barra volta a mostrar o endereço da aba. */
  #revertAddress(): void {
    this.#addressEdited = false;
    this.omnibox.value = this.#addressSynced;
  }

  /**
   * Escreve a URL da aba na barra de endereço **sem destruir o que o usuário
   * está digitando** — e **sem deixar a barra mentir**.
   *
   * `#render()` é chamado a cada `TabUpdate` — título, favicon, `loading`
   * assentando — e antes disso atribuía `omnibox.value` sem condição nenhuma.
   * Numa aba nova o valor escrito é `""`, então abrir uma aba e digitar um
   * endereço rápido fazia o texto desaparecer e o Enter enviar vazio.
   *
   * A regra tem dois lados, e o segundo é tão importante quanto o primeiro:
   *
   * 1. Atualização da **mesma aba com a mesma URL** (título, favicon, fim do
   *    carregamento) respeita o rascunho — era o defeito original.
   * 2. **Troca de aba** ou **URL diferente da última informada** sobrescreve o
   *    rascunho. URL diferente significa navegação de verdade — clique em link,
   *    redirecionamento, voltar/avançar — e aí o rascunho está velho. Sem isso,
   *    um rascunho abandonado congelaria a barra pelo resto da vida da aba e ela
   *    passaria a exibir um endereço que não é o da página: exatamente a mentira
   *    que o bloco A1/SEC01 existe para impedir.
   */
  syncAddress(value: string, tabId: string | undefined): void {
    const switchedTab = tabId !== this.#addressTabId;
    const navigated = value !== this.#addressSynced;
    this.#addressTabId = tabId;
    this.#addressSynced = value;
    if (!switchedTab && !navigated && this.#addressEdited) return;
    this.#addressEdited = false;
    this.omnibox.value = value;
  }

  focusOmnibox(): void {
    this.address.hidden = false;
    this.omnibox.focus(); this.omnibox.select();
  }
}
