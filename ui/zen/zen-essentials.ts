type ActionHandler = () => void;

export class ZenEssentials {
  #panel: HTMLElement | null = null;
  readonly #actions = new Map<string, ActionHandler>();

  constructor(private readonly root: HTMLElement) {}

  mount(): void {
    if (this.#panel) return;
    const panel = document.createElement("div");
    panel.dataset["zenEssentials"] = "true";
    panel.setAttribute("role", "toolbar");
    panel.setAttribute("aria-label", "Controles essenciais");
    this.root.appendChild(panel);
    this.#panel = panel;
  }

  unmount(): void {
    this.#panel?.remove();
    this.#panel = null;
  }

  registerAction(id: string, handler: ActionHandler): void {
    this.#actions.set(id, handler);
  }

  hasAction(id: string): boolean {
    return this.#actions.has(id);
  }

  invokeAction(id: string): void {
    this.#actions.get(id)?.();
  }
}
