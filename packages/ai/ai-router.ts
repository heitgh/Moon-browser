import type { AiProvider, AiCompletionOptions, AiCompletionResult, AiMessage, AiStreamChunk } from "./provider.js";

export type ProviderPriority = readonly string[];

export class AiRouter {
  readonly #providers = new Map<string, AiProvider>();
  #priority: ProviderPriority;

  constructor(providers: readonly AiProvider[], priority?: ProviderPriority) {
    for (const p of providers) {
      this.#providers.set(p.id, p);
    }
    this.#priority = priority ?? providers.map(p => p.id);
  }

  get providers(): readonly AiProvider[] {
    return this.#priority
      .map(id => this.#providers.get(id))
      .filter((p): p is AiProvider => p !== undefined);
  }

  async resolveProvider(preferredId?: string): Promise<AiProvider> {
    if (preferredId) {
      const p = this.#providers.get(preferredId);
      if (p && await p.isAvailable()) return p;
    }

    for (const id of this.#priority) {
      const p = this.#providers.get(id);
      if (p && await p.isAvailable()) return p;
    }

    throw new Error("Nenhum provider de IA disponível");
  }

  async complete(
    messages: readonly AiMessage[],
    options: AiCompletionOptions & { preferProvider?: string } = {}
  ): Promise<AiCompletionResult> {
    const provider = await this.resolveProvider(options.preferProvider);
    return provider.complete(messages, options);
  }

  async *stream(
    messages: readonly AiMessage[],
    options: AiCompletionOptions & { preferProvider?: string } = {}
  ): AsyncIterable<AiStreamChunk> {
    const provider = await this.resolveProvider(options.preferProvider);
    yield* provider.stream(messages, options);
  }
}

