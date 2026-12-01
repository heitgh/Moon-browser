import type {
  AiCompletionOptions,
  AiCompletionResult,
  AiMessage,
  AiProvider,
  AiStreamChunk,
} from "../provider.js";

export interface OllamaProviderConfig {
  readonly baseUrl?: string;
  readonly defaultModel?: string;
  readonly timeoutMs?: number;
}

const DEFAULT_BASE_URL = "http://localhost:11434";
const DEFAULT_MODEL = "llama3.2";

export class OllamaProvider implements AiProvider {
  readonly id = "ollama";
  readonly name = "Ollama (local)";
  #available = false;

  constructor(private readonly config: OllamaProviderConfig = {}) {}

  get available(): boolean {
    return this.#available;
  }

  async isAvailable(): Promise<boolean> {
    const baseUrl = this.config.baseUrl ?? DEFAULT_BASE_URL;
    try {
      const res = await fetch(`${baseUrl}/api/tags`, {
        signal: AbortSignal.timeout(2000),
      });
      this.#available = res.ok;
    } catch {
      this.#available = false;
    }
    return this.#available;
  }

  async complete(
    messages: readonly AiMessage[],
    options: AiCompletionOptions = {}
  ): Promise<AiCompletionResult> {
    const baseUrl = this.config.baseUrl ?? DEFAULT_BASE_URL;
    const model = options.model ?? this.config.defaultModel ?? DEFAULT_MODEL;

    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: messages.map(m => ({ role: m.role, content: m.content })),
        stream: false,
        ...(options.temperature !== undefined ? { options: { temperature: options.temperature } } : {}),
      }),
      signal: options.signal,
    });

    if (!response.ok) {
      const err = await response.text().catch(() => response.statusText);
      throw new Error(`Ollama error ${response.status}: ${err}`);
    }

    const data = await response.json() as OllamaChatResponse;
    return {
      text: data.message.content,
      inputTokens: data.prompt_eval_count,
      outputTokens: data.eval_count,
      model: data.model,
    };
  }

  async *stream(
    messages: readonly AiMessage[],
    options: AiCompletionOptions = {}
  ): AsyncIterable<AiStreamChunk> {
    const baseUrl = this.config.baseUrl ?? DEFAULT_BASE_URL;
    const model = options.model ?? this.config.defaultModel ?? DEFAULT_MODEL;

    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: messages.map(m => ({ role: m.role, content: m.content })),
        stream: true,
        ...(options.temperature !== undefined ? { options: { temperature: options.temperature } } : {}),
      }),
      signal: options.signal,
    });

    if (!response.ok || !response.body) {
      const err = await response.text().catch(() => response.statusText);
      throw new Error(`Ollama stream error ${response.status}: ${err}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const event = JSON.parse(line) as OllamaStreamEvent;
            yield { delta: event.message?.content ?? "", done: event.done };
            if (event.done) return;
          } catch {
            // skip malformed
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    yield { delta: "", done: true };
  }
}

interface OllamaChatResponse {
  readonly model: string;
  readonly message: { readonly role: string; readonly content: string };
  readonly prompt_eval_count?: number;
  readonly eval_count?: number;
}

interface OllamaStreamEvent {
  readonly model: string;
  readonly message: { readonly role: string; readonly content: string };
  readonly done: boolean;
}
