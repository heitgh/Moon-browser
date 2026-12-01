import { TabGroup, type TabGroupModel } from "./tab-group.js";
import type { Tab } from "./tab.js";
import type { TabModel } from "../models/tab-model.js";

export interface CreateStackOptions {
  readonly color?: string;
  readonly workspaceId?: string;
}

function randomId(): string {
  return `stack-${Math.random().toString(36).slice(2, 10)}`;
}

export class TabStackManager {
  readonly #stacks = new Map<string, TabGroup>();

  list(): readonly TabGroup[] {
    return [...this.#stacks.values()];
  }

  get(stackId: string): TabGroup | undefined {
    return this.#stacks.get(stackId);
  }

  create(
    name: string,
    tabs: readonly TabModel[],
    options: CreateStackOptions = {}
  ): TabGroup {
    const id = randomId();
    const now = Date.now();
    const model: TabGroupModel = {
      id,
      name,
      color: options.color,
      collapsed: false,
      workspaceId: options.workspaceId,
      createdAt: now,
      updatedAt: now,
    };
    const stack = new TabGroup(model, tabs.map(t => t.id));
    this.#stacks.set(id, stack);
    return stack;
  }

  stackOf(tabId: string): TabGroup | undefined {
    for (const stack of this.#stacks.values()) {
      if (stack.has(tabId)) return stack;
    }
    return undefined;
  }

  addTab(stackId: string, tab: Tab | TabModel): void {
    const target = this.#require(stackId);
    // Remove from previous stack if any (tab can only belong to one stack)
    const previous = this.stackOf(tab.id);
    if (previous && previous !== target) {
      previous.remove(tab.id);
      if (previous.tabIds.length === 0) {
        this.#stacks.delete(previous.model.id);
      }
    }
    target.add(tab as Tab);
  }

  removeTab(stackId: string, tabId: string): void {
    const stack = this.#require(stackId);
    stack.remove(tabId);
    if (stack.tabIds.length === 0) {
      this.#stacks.delete(stackId);
    }
  }

  setCollapsed(stackId: string, collapsed: boolean): void {
    this.#require(stackId).setCollapsed(collapsed);
  }

  rename(stackId: string, name: string): void {
    this.#require(stackId).rename(name);
  }

  dissolve(stackId: string): readonly string[] {
    const stack = this.#require(stackId);
    const ids = [...stack.tabIds];
    this.#stacks.delete(stackId);
    return ids;
  }

  merge(
    stackAId: string,
    stackBId: string,
    newName: string,
    options: CreateStackOptions = {}
  ): TabGroup {
    const a = this.#require(stackAId);
    const b = this.#require(stackBId);
    const allIds = [...a.tabIds, ...b.tabIds];
    this.#stacks.delete(stackAId);
    this.#stacks.delete(stackBId);

    const id = randomId();
    const now = Date.now();
    const model: TabGroupModel = {
      id,
      name: newName,
      color: options.color ?? a.model.color,
      collapsed: false,
      workspaceId: options.workspaceId ?? a.model.workspaceId,
      createdAt: now,
      updatedAt: now,
    };
    const merged = new TabGroup(model, allIds);
    this.#stacks.set(id, merged);
    return merged;
  }

  #require(stackId: string): TabGroup {
    const stack = this.#stacks.get(stackId);
    if (!stack) {
      throw new Error(`Stack não encontrado: ${stackId}`);
    }
    return stack;
  }
}

