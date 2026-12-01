import { shouldPauseAnimatedWallpaper } from "../../../packages/wallpaper/playback.js";
import { builtinSiteIcon } from "../site-icons.js";
import type {
  CustomizationConfig,
  HomeWidgetId,
  WallpaperSettings,
} from "../../customization/customization-schema.js";
import type {
  ManagedDownload,
  ProfileHistoryEntry,
  SavedLink,
  Shortcut,
  Tab,
  Workspace,
} from "../contracts.js";
import { button, element, icon } from "../dom.js";

const DEFAULT_SHORTCUTS: readonly Shortcut[] = [
  { id: "github", name: "GitHub", url: "https://github.com" },
  { id: "youtube", name: "YouTube", url: "https://youtube.com" },
  { id: "chatgpt", name: "ChatGPT", url: "https://chatgpt.com" },
  { id: "whatsapp", name: "WhatsApp", url: "https://web.whatsapp.com" },
];

export interface HomeRuntimeData {
  readonly shortcuts: readonly Shortcut[];
  readonly bookmarks: readonly SavedLink[];
  readonly history: readonly ProfileHistoryEntry[];
  readonly tabs: readonly Tab[];
  readonly workspaces: readonly Workspace[];
  readonly downloads: readonly ManagedDownload[];
  readonly notes: string;
  readonly favicons: Readonly<Record<string, string>>;
}

export interface HomeEditorHandlers {
  readonly onBegin: () => void;
  readonly onMove: (source: HomeWidgetId, target: HomeWidgetId) => void;
  readonly onNudge: (id: HomeWidgetId, direction: -1 | 1) => void;
  readonly onResize: (id: HomeWidgetId, direction: -1 | 1) => void;
  readonly onAdd: (id: HomeWidgetId) => void;
  readonly onRemove: (id: HomeWidgetId) => void;
  readonly onApply: () => Promise<boolean>;
  readonly onCancel: () => void;
  readonly onExport: () => Promise<boolean>;
  readonly onImport: () => Promise<boolean>;
}

export class HomeView {
  readonly element = element("main", "moon-home");
  readonly #wallpaper = element("div", "moon-home-wallpaper");
  readonly #grid = element("div", "moon-home-grid");
  readonly #editor = element("div", "moon-home-editor");
  readonly #tray = element("div", "moon-home-content-tray");
  readonly #editorStatus = element("span", "moon-home-editor-status");
  #config: CustomizationConfig | undefined;
  #data: HomeRuntimeData = {
    shortcuts: [],
    bookmarks: [],
    history: [],
    tabs: [],
    workspaces: [],
    downloads: [],
    notes: "",
    favicons: {},
  };
  #clockTimer: number | undefined;
  #suggestionTimer: number | undefined;
  #suggestionRequest = 0;
  #editing = false;
  #draggedWidget: HomeWidgetId | undefined;
  #wallpaperSettings: WallpaperSettings | undefined;
  #motionPreference: MediaQueryList | undefined;
  #lowPower = false;
  #hostVisible = true;
  readonly #visibilityListener = (): void => this.#renderWallpaper();
  readonly #motionListener = (): void => this.#renderWallpaper();

  constructor(
    readonly onNavigate: (value: string) => void,
    readonly onOpenNew: (value: string) => void = onNavigate,
    readonly onOpenFocus: () => void = () => undefined,
    readonly editorHandlers?: HomeEditorHandlers,
  ) {
    this.#buildEditor();
    this.element.append(this.#wallpaper, this.#grid, this.#editor, this.#tray);
    document.addEventListener("visibilitychange", this.#visibilityListener);
    if (typeof matchMedia === "function") {
      this.#motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
      this.#motionPreference.addEventListener("change", this.#motionListener);
    }
    const getBattery = (
      navigator as Navigator & {
        readonly getBattery?: () => Promise<{
          readonly charging: boolean;
          readonly level: number;
          addEventListener(type: string, listener: () => void): void;
        }>;
      }
    ).getBattery;
    if (getBattery)
      void getBattery
        .call(navigator)
        .then((battery) => {
          const update = (): void => {
            this.#lowPower = !battery.charging && battery.level <= 0.2;
            this.#renderWallpaper();
          };
          battery.addEventListener("chargingchange", update);
          battery.addEventListener("levelchange", update);
          update();
        })
        .catch(() => undefined);
  }

  apply(config: CustomizationConfig): void {
    this.#config = config;
    this.#applyWallpaper(config.appearance.wallpaper);
    this.#render();
  }
  updateData(data: HomeRuntimeData): void {
    this.#data = data;
    this.#render();
  }
  setVisible(visible: boolean): void {
    this.#hostVisible = visible;
    this.#renderWallpaper();
  }
  focusSearch(): void {
    this.#grid
      .querySelector<HTMLInputElement>(".moon-home-search-input")
      ?.focus();
  }
  startClock(): void {
    this.#clockTimer = window.setInterval(() => this.#updateTimes(), 30_000);
    this.#updateTimes();
  }
  dispose(): void {
    if (this.#clockTimer !== undefined) window.clearInterval(this.#clockTimer);
    if (this.#suggestionTimer !== undefined) window.clearTimeout(this.#suggestionTimer);
    document.removeEventListener("visibilitychange", this.#visibilityListener);
    this.#motionPreference?.removeEventListener("change", this.#motionListener);
  }

  #render(): void {
    if (!this.#config) return;
    const { home } = this.#config;
    this.element.dataset.cardStyle = home.cardStyle;
    this.element.dataset.preset = home.preset;
    this.#grid.style.justifySelf = home.horizontalAlign;
    this.#grid.style.alignSelf = home.verticalAlign;
    const widgets = [...home.widgets]
      .filter((widget) => widget.visible)
      .sort((a, b) => a.order - b.order);
    const fragment = document.createDocumentFragment();
    for (const state of widgets) {
      const widget = this.#widget(state.id);
      widget.classList.add("moon-home-widget");
      widget.dataset.widget = state.id;
      widget.style.setProperty(
        "--moon-widget-columns",
        String(Math.min(home.columns, state.columns)),
      );
      widget.style.setProperty("--moon-widget-opacity", String(state.opacity));
      if (this.#editing) this.#decorateWidget(widget, state.id);
      fragment.append(widget);
    }
    this.#grid.replaceChildren(fragment);
    this.#updateTimes();
    this.#renderEditor();
  }

  #buildEditor(): void {
    if (!this.editorHandlers) {
      this.#editor.hidden = true;
      this.#tray.hidden = true;
      return;
    }
    const edit = button(
      "moon-secondary-button moon-home-edit",
      "Editar Home",
      "grid",
    );
    edit.append(element("span", "", "Editar Home"));
    edit.addEventListener("click", () => {
      if (this.#editing) return;
      this.#editing = true;
      this.editorHandlers?.onBegin();
      this.#render();
    });
    const exportHome = button(
      "moon-secondary-button",
      "Exportar arquivo .moonhome",
      "download",
    );
    exportHome.append(element("span", "", "Exportar"));
    exportHome.addEventListener(
      "click",
      () =>
        void this.#runEditorAction("Exportando…", () =>
          this.editorHandlers!.onExport(),
        ),
    );
    const importHome = button(
      "moon-secondary-button",
      "Importar arquivo .moonhome",
      "download",
    );
    importHome.append(element("span", "", "Importar"));
    importHome.addEventListener(
      "click",
      () =>
        void this.#runEditorAction("Importando…", () =>
          this.editorHandlers!.onImport(),
        ),
    );
    const cancel = button("moon-secondary-button", "Cancelar edição da Home");
    cancel.append(element("span", "", "Cancelar"));
    cancel.addEventListener("click", () => {
      this.editorHandlers?.onCancel();
      this.#editing = false;
      this.#editorStatus.textContent = "Edição cancelada.";
      this.#render();
    });
    const apply = button("moon-primary-button", "Aplicar edição da Home");
    apply.append(element("span", "", "Aplicar"));
    apply.addEventListener("click", () => void this.#applyEditor());
    this.#editor.append(
      edit,
      this.#editorStatus,
      exportHome,
      importHome,
      cancel,
      apply,
    );
  }

  #renderEditor(): void {
    if (!this.editorHandlers || !this.#config) return;
    this.element.classList.toggle("is-home-editing", this.#editing);
    this.#editor.querySelector<HTMLElement>(".moon-home-edit")!.hidden =
      this.#editing;
    [...this.#editor.children].slice(1).forEach((node) => {
      (node as HTMLElement).hidden = !this.#editing;
    });
    this.#tray.hidden = !this.#editing;
    if (!this.#editing) {
      this.#tray.replaceChildren();
      return;
    }
    const title = element("strong", "", "Adicionar conteúdo");
    const list = element("div", "moon-home-content-list");
    this.#config.home.widgets
      .filter((widget) => !widget.visible)
      .forEach((widget) => {
        const add = button(
          "moon-secondary-button",
          `Adicionar ${widget.id}`,
          "plus",
        );
        add.append(element("span", "", widgetLabel(widget.id)));
        add.addEventListener("click", () =>
          this.editorHandlers?.onAdd(widget.id),
        );
        list.append(add);
      });
    if (!list.childElementCount)
      list.append(element("small", "", "Todos os widgets estão visíveis."));
    this.#tray.replaceChildren(title, list);
  }

  #decorateWidget(widget: HTMLElement, id: HomeWidgetId): void {
    widget.classList.add("is-editable");
    widget.tabIndex = 0;
    widget.setAttribute(
      "aria-label",
      `${widgetLabel(id)}. Alt e setas para mover; Alt, Shift e setas laterais para redimensionar.`,
    );
    widget.setAttribute("aria-grabbed", "false");
    const remove = button(
      "moon-home-widget-remove",
      `Remover ${widgetLabel(id)}`,
      "close",
    );
    remove.addEventListener("click", (event) => {
      event.stopPropagation();
      this.editorHandlers?.onRemove(id);
    });
    widget.append(remove);
    const resize = button(
      "moon-home-widget-resize",
      `Redimensionar ${widgetLabel(id)}`,
      "grid",
    );
    let resizeX: number | undefined;
    resize.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      resizeX = event.clientX;
      resize.setPointerCapture(event.pointerId);
    });
    resize.addEventListener("pointermove", (event) => {
      if (resizeX === undefined) return;
      const delta = event.clientX - resizeX;
      if (Math.abs(delta) < 32) return;
      this.editorHandlers?.onResize(id, delta < 0 ? -1 : 1);
      resizeX = event.clientX;
    });
    const stopResize = (event: PointerEvent): void => {
      if (resizeX === undefined) return;
      resizeX = undefined;
      if (resize.hasPointerCapture(event.pointerId))
        resize.releasePointerCapture(event.pointerId);
    };
    resize.addEventListener("pointerup", stopResize);
    resize.addEventListener("pointercancel", stopResize);
    widget.append(resize);
    widget.addEventListener("keydown", (event) => {
      if (
        !event.altKey ||
        !["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"].includes(event.key)
      )
        return;
      event.preventDefault();
      if (
        event.shiftKey &&
        (event.key === "ArrowLeft" || event.key === "ArrowRight")
      )
        this.editorHandlers?.onResize(id, event.key === "ArrowLeft" ? -1 : 1);
      else
        this.editorHandlers?.onNudge(
          id,
          event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1,
        );
    });
    widget.addEventListener("pointerdown", (event) => {
      if (
        event.button !== 0 ||
        (event.target as HTMLElement).closest("button,input,a")
      )
        return;
      this.#draggedWidget = id;
      widget.setPointerCapture(event.pointerId);
      widget.setAttribute("aria-grabbed", "true");
    });
    widget.addEventListener("pointerup", (event) => {
      if (!this.#draggedWidget) return;
      const target = document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest<HTMLElement>("[data-widget]")?.dataset.widget as
        HomeWidgetId | undefined;
      widget.releasePointerCapture(event.pointerId);
      widget.setAttribute("aria-grabbed", "false");
      if (target && target !== this.#draggedWidget)
        this.editorHandlers?.onMove(this.#draggedWidget, target);
      this.#draggedWidget = undefined;
    });
    widget.addEventListener("pointercancel", () => {
      this.#draggedWidget = undefined;
      widget.setAttribute("aria-grabbed", "false");
    });
  }

  async #applyEditor(): Promise<void> {
    if (!this.editorHandlers) return;
    this.#editorStatus.textContent = "Salvando…";
    if (!(await this.editorHandlers.onApply())) {
      this.#editorStatus.textContent =
        "Falha ao salvar; a edição continua aberta.";
      return;
    }
    this.#editing = false;
    this.#editorStatus.textContent = "Home aplicada.";
    this.#render();
  }

  async #runEditorAction(
    message: string,
    action: () => Promise<boolean>,
  ): Promise<void> {
    this.#editorStatus.textContent = message;
    try {
      this.#editorStatus.textContent = (await action())
        ? "Concluído."
        : "Operação cancelada.";
    } catch (error) {
      this.#editorStatus.textContent =
        error instanceof Error ? error.message : String(error);
    }
  }

  #widget(id: HomeWidgetId): HTMLElement {
    if (id === "clock") return element("time", "moon-home-clock");
    if (id === "date") return element("time", "moon-home-date");
    if (id === "greeting") {
      const section = this.#card("moon-home-greeting-widget", "Moon");
      const identity = element("div", "moon-home-identity");
      identity.append(
        icon("moon", "moon-home-logo"),
        element("strong", "", "Moon"),
      );
      section.append(
        identity,
        element("p", "moon-home-greeting", this.#config?.home.greeting ?? ""),
      );
      return section;
    }
    if (id === "search") return this.#search();
    if (id === "shortcuts") return this.#shortcuts();
    if (id === "favorites")
      return this.#links(
        "Favoritos",
        this.#data.bookmarks.slice(0, 8),
        "Nenhum favorito salvo.",
      );
    if (id === "recentTabs")
      return this.#links(
        "Abas recentes",
        this.#data.tabs
          .filter((tab) => tab.url.startsWith("http"))
          .slice(-8)
          .reverse()
          .map((tab) => ({
            id: tab.id,
            title: tab.title,
            url: tab.url,
            time: 0,
          })),
        "Nenhuma aba da web aberta.",
      );
    if (id === "sessions") return this.#sessions();
    if (id === "notes") {
      const card = this.#card("", "Notas");
      card.append(
        element(
          "p",
          "moon-widget-copy",
          this.#data.notes.trim() || "Nenhuma anotação local.",
        ),
      );
      return card;
    }
    if (id === "downloads") return this.#downloads();
    if (id === "focus") return this.#focus();
    if (id === "performance") return this.#performance();
    const empty: Readonly<
      Record<"tasks" | "calendar" | "reading", readonly [string, string]>
    > = {
      tasks: ["Tarefas", "Nenhuma tarefa local."],
      calendar: ["Calendário", "Nenhum calendário conectado."],
      reading: ["Leitura", "Nenhum item na lista de leitura."],
    };
    const [title, description] = empty[id as keyof typeof empty] ?? [
      "Widget",
      "Sem dados disponíveis.",
    ];
    const card = this.#card("", title);
    card.append(element("p", "moon-widget-empty", description));
    return card;
  }

  #search(): HTMLElement {
    const form = element("form", "moon-home-search");
    const input = element("input", "moon-home-search-input");
    input.type = "search";
    input.placeholder = "Pesquisar ou digitar endereço";
    input.setAttribute("aria-label", input.placeholder);
    input.setAttribute("role", "combobox"); input.setAttribute("aria-autocomplete", "list"); input.setAttribute("aria-expanded", "false");
    const suggestions = element("div", "moon-home-suggestions"); suggestions.id = `moon-suggestions-${crypto.randomUUID()}`; suggestions.setAttribute("role", "listbox"); suggestions.hidden = true; input.setAttribute("aria-controls", suggestions.id);
    const submit = button("moon-home-search-button", "Pesquisar", "search");
    submit.type = "submit";
    form.append(
      icon("search"),
      input,
      element("kbd", "moon-shortcut", "Ctrl K"),
      submit,
      suggestions,
    );
    const close = (): void => { suggestions.hidden = true; suggestions.replaceChildren(); input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); };
    const choose = (button: HTMLButtonElement): void => { const value = button.dataset.value; if (!value) return; input.value = value; close(); this.onNavigate(value); };
    const select = (direction: -1 | 1): void => { const items = [...suggestions.querySelectorAll<HTMLButtonElement>("[role=option]")]; if (!items.length) return; const current = items.findIndex(item => item.id === input.getAttribute("aria-activedescendant")); const next = items[(current + direction + items.length) % items.length]!; input.setAttribute("aria-activedescendant", next.id); next.scrollIntoView({ block: "nearest" }); };
    input.addEventListener("input", () => { if (this.#suggestionTimer !== undefined) window.clearTimeout(this.#suggestionTimer); const request = ++this.#suggestionRequest; this.#suggestionTimer = window.setTimeout(() => { if (request !== this.#suggestionRequest) return; this.#renderSuggestions(input.value, suggestions, choose); input.setAttribute("aria-expanded", String(!suggestions.hidden)); }, 100); });
    input.addEventListener("keydown", event => { if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); if (suggestions.hidden) this.#renderSuggestions(input.value, suggestions, choose); select(event.key === "ArrowDown" ? 1 : -1); } else if (event.key === "Escape") { event.preventDefault(); close(); } else if (event.key === "Enter") { const active = suggestions.querySelector<HTMLButtonElement>(`#${CSS.escape(input.getAttribute("aria-activedescendant") ?? "")}`); if (active) { event.preventDefault(); choose(active); } } });
    input.addEventListener("blur", () => window.setTimeout(close, 120));
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const value = input.value.trim();
      if (value) this.onNavigate(value);
    });
    return form;
  }

  #renderSuggestions(query: string, container: HTMLElement, choose: (button: HTMLButtonElement) => void): void {
    const term = query.trim().toLocaleLowerCase("pt-BR"); if (!term) { container.hidden = true; container.replaceChildren(); return; }
    const candidates = [
      ...this.#data.tabs.filter(tab => tab.url.startsWith("http")).map(tab => ({ kind: "Aba", title: tab.title || tab.url, url: tab.url })),
      ...this.#data.bookmarks.map(item => ({ kind: "Favorito", title: item.title || item.url, url: item.url })),
      ...this.#data.history.map(item => ({ kind: "Histórico", title: item.title || item.url, url: item.url }))
    ].filter(item => `${item.title} ${item.url}`.toLocaleLowerCase("pt-BR").includes(term));
    const seen = new Set<string>(); const fragment = document.createDocumentFragment();
    for (const item of candidates) { if (seen.has(item.url) || seen.size >= 8) continue; seen.add(item.url); const option = button("moon-home-suggestion", `Abrir ${item.title}`); option.id = `moon-suggestion-${crypto.randomUUID()}`; option.setAttribute("role", "option"); option.dataset.value = item.url; const copy = element("span", "moon-list-copy"); copy.append(element("strong", "", item.title), element("small", "", `${item.kind} · ${hostname(item.url)}`)); option.append(this.#siteMark(item.url, hostname(item.url).slice(0, 1).toUpperCase()), copy); option.addEventListener("mousedown", event => event.preventDefault()); option.addEventListener("click", () => choose(option)); fragment.append(option); }
    container.replaceChildren(fragment); container.hidden = !container.childElementCount;
  }

  #shortcuts(): HTMLElement {
    const card = this.#card("moon-shortcuts-card", "Atalhos");
    const grid = element("div", "moon-home-shortcuts");
    for (const item of [...DEFAULT_SHORTCUTS, ...this.#data.shortcuts]) {
      const shortcut = button("moon-shortcut-button", item.name);
      shortcut.append(
        this.#siteMark(
          item.url,
          item.name.slice(0, 2).toUpperCase(),
          "moon-shortcut-mark",
        ),
        element("span", "moon-shortcut-label", item.name),
      );
      shortcut.addEventListener("click", () =>
        item.openIn === "new"
          ? this.onOpenNew(item.url)
          : this.onNavigate(item.url),
      );
      grid.append(shortcut);
    }
    card.append(grid);
    return card;
  }

  #links(
    title: string,
    links: readonly SavedLink[],
    empty: string,
  ): HTMLElement {
    const card = this.#card("", title);
    if (!links.length) {
      card.append(element("p", "moon-widget-empty", empty));
      return card;
    }
    const list = element("div", "moon-home-link-list");
    links.forEach((link) => {
      const item = button("moon-home-link", `Abrir ${link.title || link.url}`);
      const copy = element("span", "moon-list-copy");
      copy.append(
        element("strong", "", link.title || hostname(link.url)),
        element("small", "", hostname(link.url)),
      );
      item.append(
        this.#siteMark(link.url, hostname(link.url).slice(0, 1).toUpperCase()),
        copy,
      );
      item.addEventListener("click", () => this.onNavigate(link.url));
      list.append(item);
    });
    card.append(list);
    return card;
  }

  #sessions(): HTMLElement {
    const card = this.#card("", "Workspaces");
    const list = element("div", "moon-widget-metrics");
    this.#data.workspaces.forEach((workspace) => {
      const count = this.#data.tabs.filter(
        (tab) => (tab.workspaceId ?? "research") === workspace.id,
      ).length;
      const row = element("div", "moon-widget-metric");
      row.append(
        element("strong", "", workspace.name),
        element("span", "", `${count} ${count === 1 ? "aba" : "abas"}`),
      );
      list.append(row);
    });
    card.append(list);
    return card;
  }

  #downloads(): HTMLElement {
    const card = this.#card("", "Downloads");
    const items = this.#data.downloads.slice(0, 5);
    if (!items.length) {
      card.append(
        element("p", "moon-widget-empty", "Nenhum download nesta sessão."),
      );
      return card;
    }
    const list = element("div", "moon-widget-metrics");
    items.forEach((download) => {
      const row = element("div", "moon-widget-metric");
      row.append(
        element("strong", "", download.filename),
        element(
          "span",
          "",
          download.state === "in-progress"
            ? `${Math.round(download.percentage ?? 0)}%`
            : download.state,
        ),
      );
      list.append(row);
    });
    card.append(list);
    return card;
  }

  #focus(): HTMLElement {
    const card = this.#card("", "Foco");
    card.append(
      element(
        "p",
        "moon-widget-copy",
        "Sessões temporizadas, Pomodoro ou contínuas com Zen reversível.",
      ),
    );
    const action = button(
      "moon-primary-button",
      "Configurar sessão de foco",
      "play",
    );
    action.append(element("span", "", "Abrir Foco"));
    action.addEventListener("click", this.onOpenFocus);
    card.append(action);
    return card;
  }

  #performance(): HTMLElement {
    const card = this.#card("", "Performance");
    const list = element("div", "moon-widget-metrics");
    const values = [
      ["Abas", String(this.#data.tabs.length)],
      ["Núcleos lógicos", String(navigator.hardwareConcurrency || "—")],
      [
        "Downloads ativos",
        String(
          this.#data.downloads.filter((item) => item.state === "in-progress")
            .length,
        ),
      ],
    ];
    values.forEach(([label, value]) => {
      const row = element("div", "moon-widget-metric");
      row.append(element("span", "", label), element("strong", "", value));
      list.append(row);
    });
    card.append(list);
    return card;
  }

  #siteMark(
    url: string,
    fallback: string,
    className = "moon-site-mark",
  ): HTMLElement {
    const mark = element("span", className);
    const source = builtinSiteIcon(url) ?? this.#data.favicons[origin(url)];
    if (source) {
      const image = document.createElement("img");
      image.src = source;
      image.alt = "";
      image.draggable = false;
      image.addEventListener("error", () => { mark.textContent = fallback; }, { once: true });
      mark.append(image);
    } else mark.textContent = fallback;
    return mark;
  }

  #card(className: string, title: string): HTMLElement {
    const card = element("section", `moon-home-card ${className}`.trim());
    if (title) card.append(element("h2", "moon-widget-title", title));
    return card;
  }
  #updateTimes(): void {
    const now = new Date();
    this.#grid
      .querySelectorAll<HTMLTimeElement>('[data-widget="clock"]')
      .forEach((node) => {
        node.dateTime = now.toISOString();
        node.textContent = new Intl.DateTimeFormat("pt-BR", {
          hour: "2-digit",
          minute: "2-digit",
        }).format(now);
      });
    this.#grid
      .querySelectorAll<HTMLTimeElement>('[data-widget="date"]')
      .forEach((node) => {
        node.dateTime = now.toISOString().slice(0, 10);
        node.textContent = new Intl.DateTimeFormat("pt-BR", {
          weekday: "long",
          day: "numeric",
          month: "long",
        }).format(now);
      });
  }
  get wallpaperElement(): HTMLElement { return this.#wallpaper; }

  #applyWallpaper(settings: WallpaperSettings): void {
    this.#wallpaperSettings = settings;
    this.#renderWallpaper();
  }
  #renderWallpaper(): void {
    const settings = this.#wallpaperSettings;
    if (!settings) return;
    const paused = shouldPauseAnimatedWallpaper({
      type: settings.type,
      animate: settings.animate,
      hostVisible: this.#hostVisible,
      documentHidden: document.hidden,
      lowPower: this.#lowPower,
      reducedMotion: this.#motionPreference?.matches === true
    });
    const imageSource = paused
      ? settings.fallbackData
      : settings.type === "https"
        ? settings.cachedData
        : settings.source;
    this.#wallpaper.dataset.playback = paused ? "paused" : "running";
    this.#wallpaper.dataset.fallback = paused
      ? settings.fallbackData
        ? "poster"
        : "color"
      : "none";
    this.#wallpaper.style.backgroundImage =
      settings.type === "color"
        ? "none"
        : settings.type === "gradient"
          ? settings.source
          : imageSource
            ? `url(${JSON.stringify(imageSource)})`
            : "none";
    this.#wallpaper.style.backgroundColor =
      settings.type === "color"
        ? settings.source
        : paused && !settings.fallbackData
          ? (this.#config?.appearance.colors.background ?? "")
          : "";
    this.#wallpaper.style.backgroundSize = settings.fit;
    this.#wallpaper.style.backgroundPosition = settings.position;
    this.#wallpaper.style.backgroundRepeat = settings.repeat
      ? "repeat"
      : "no-repeat";
  }
}

function hostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}
function origin(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return url;
  }
}
function widgetLabel(id: HomeWidgetId): string {
  return {
    clock: "Relógio",
    date: "Data",
    greeting: "Saudação",
    search: "Pesquisa",
    shortcuts: "Atalhos",
    favorites: "Favoritos",
    recentTabs: "Abas recentes",
    sessions: "Workspaces",
    tasks: "Tarefas",
    notes: "Notas",
    downloads: "Downloads",
    focus: "Foco",
    calendar: "Calendário",
    reading: "Leitura",
    performance: "Performance",
  }[id];
}
