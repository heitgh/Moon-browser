import { DEFAULT_ZEN_SETTINGS, type ZenSettings } from "./zen-settings.js";

export class ZenMode {
  #active = false;

  constructor(
    readonly root: HTMLElement,
    readonly settings: ZenSettings = DEFAULT_ZEN_SETTINGS
  ) {}

  get active(): boolean {
    return this.#active;
  }

  async enter(): Promise<void> {
    if (this.#active) return;
    this.#active = true;
    this.root.dataset["zen"] = "true";
    if (this.settings.compactMode) {
      this.root.dataset["zenCompact"] = "true";
    }
    if (this.settings.enterFullscreen && !document.fullscreenElement) {
      await this.root.requestFullscreen();
    }
  }

  async exit(): Promise<void> {
    if (!this.#active) return;
    this.#active = false;
    delete this.root.dataset["zen"];
    delete this.root.dataset["zenCompact"];
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    }
  }

  toggle(): Promise<void> {
    return this.#active ? this.exit() : this.enter();
  }
}

