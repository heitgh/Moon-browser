import { installZenGestures } from "./zen-gestures.js";
import { ZenGlance } from "./zen-glance.js";
import { ZenEssentials } from "./zen-essentials.js";
import type { ZenMode } from "./zen-mode.js";

export class ZenController {
  #disposeGestures?: () => void;
  #glance?: ZenGlance;
  #essentials?: ZenEssentials;

  constructor(readonly mode: ZenMode) {}

  start(): void {
    this.#disposeGestures ??= installZenGestures(this.mode);

    if (this.mode.settings.glance.enabled && !this.#glance) {
      this.#glance = new ZenGlance(this.mode.root, this.mode.settings.glance);
    }

    if (!this.#essentials) {
      this.#essentials = new ZenEssentials(this.mode.root);
    }
  }

  stop(): void {
    this.#disposeGestures?.();
    this.#disposeGestures = undefined;
    this.#glance?.dispose();
    this.#glance = undefined;
    this.#essentials?.unmount();
    this.#essentials = undefined;
  }

  enter(): Promise<void> {
    this.#essentials?.mount();
    return this.mode.enter();
  }

  exit(): Promise<void> {
    this.#essentials?.unmount();
    return this.mode.exit();
  }

  toggle(): Promise<void> {
    return this.mode.active ? this.exit() : this.enter();
  }

  get glance(): ZenGlance | undefined {
    return this.#glance;
  }

  get essentials(): ZenEssentials | undefined {
    return this.#essentials;
  }
}
