export interface ZenGlanceOptions {
  readonly edgePx: number;
  readonly revealMs: number;
  readonly hideMs: number;
}

type GlanceEdge = "top" | "left";

export class ZenGlance {
  #revealed = false;
  #revealTimer: ReturnType<typeof setTimeout> | undefined;
  #hideTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly root: HTMLElement,
    private readonly options: ZenGlanceOptions
  ) {}

  get revealed(): boolean {
    return this.#revealed;
  }

  async onMouseMove(x: number, y: number): Promise<void> {
    const edge = this.#detectEdge(x, y);

    if (edge) {
      clearTimeout(this.#hideTimer);
      this.#hideTimer = undefined;

      if (!this.#revealed) {
        if (this.options.revealMs === 0) {
          this.#reveal(edge);
        } else {
          this.#revealTimer ??= setTimeout(() => {
            this.#reveal(edge);
          }, this.options.revealMs);
        }
      }
    } else {
      clearTimeout(this.#revealTimer);
      this.#revealTimer = undefined;

      if (this.#revealed) {
        if (this.options.hideMs === 0) {
          this.#hide();
        } else {
          this.#hideTimer ??= setTimeout(() => {
            this.#hide();
          }, this.options.hideMs);
        }
      }
    }
  }

  dispose(): void {
    clearTimeout(this.#revealTimer);
    clearTimeout(this.#hideTimer);
    delete this.root.dataset["zenGlance"];
    this.#revealed = false;
  }

  #detectEdge(x: number, y: number): GlanceEdge | null {
    const { edgePx } = this.options;
    if (y <= edgePx) return "top";
    if (x <= edgePx) return "left";
    return null;
  }

  #reveal(edge: GlanceEdge): void {
    this.#revealed = true;
    this.root.dataset["zenGlance"] = edge;
  }

  #hide(): void {
    this.#revealed = false;
    delete this.root.dataset["zenGlance"];
  }
}
