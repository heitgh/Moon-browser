import type {
  AiCompletionOptions,
  AiCompletionResult,
  AiMessage,
  AiProvider,
  AiStreamChunk,
} from "../provider.js";

export interface OpenAiProviderConfig {
  readonly apiKey: string;
  readonly baseUrl?: string;
  readonly defaultModel?: string;
}

const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_MODEL = "gpt-4o-mini";

export class OpenAiProvider implements AiProvider {
  readonly id = "openai";
  readonly name = "OpenAI";
  #available: boolean;

  constructor(private readonly config: OpenAiProviderConfig) {
    this.#available = Boolean(config.apiKey);
  }

  get available(): boolean {
    return this.#available;
  }

  async isAvailable(): Promise<boolean> {
    if (!this.config.apiKey) { this.#available = false; return false; }
    this.#available = true;
    return true;
  }

  async complete(messages: readonly AiMessage[], options: AiCompletionOptions = {}): Promise<AiCompletionResult> {
    const baseUrl = this.config.baseUrl ?? DEFAULT_BASE_URL;
    const model = options.model ?? this.config.defaultModel ?? DEFAULT_MODEL;
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${this.config.apiKey}` },
      body: JSON.stringify({
        model,
        messages: messages.map(m => ({ role: m.role, content: m.content })),
        stream: false,
        ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
        ...(options.maxTokens !== undefined ? { max_tokens: options.maxTokens } : {}),
      }),
      signal: options.signal,
    });
    if (!response.ok) {
      const err = await response.text().catch(() => response.statusText);
      throw new Error(`OpenAI error ${response.status}: ${err}`);
    }
    const data = await response.json() as OpenAiChatResponse;
    return {
      text: data.choices[0]?.message.content ?? "",
      inputTokens: data.usage?.prompt_tokens,
      outputTokens: data.usage?.completion_tokens,
      model: data.model,
    };
  }

  async *stream(messages: readonly AiMessage[], options: AiCompletionOptions = {}): AsyncIterable<AiStreamChunk> {
    const baseUrl = this.config.baseUrl ?? DEFAULT_BASE_URL;
    const model = options.model ?? this.config.defaultModel ?? DEFAULT_MODEL;
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${this.config.apiKey}` },
      body: JSON.stringify({
        model,
        messages: messages.map(m => ({ role: m.role, content: m.content })),
        stream: true,
        ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
      }),
      signal: options.signal,
    });
    if (!response.ok || !response.body) {
      const err = await response.text().catch(() => response.statusText);
      throw new Error(`OpenAI stream error ${response.status}: ${err}`);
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
          const trimmed = line.replace(/^data: /, "").trim();
          if (!trimmed || trimmed === "[DONE]") continue;
          try {
            const event = JSON.parse(trimmed) as OpenAiStreamEvent;
            const delta = event.choices[0]?.delta.content ?? "";
            const isDone = event.choices[0]?.finish_reason !== null;
            yield { delta, done: isDone };
            if (isDone) return;
          } catch { /* skip */ }
        }
      }
    } finally {
      reader.releaseLock();
    }
    yield { delta: "", done: true };
  }
}

interface OpenAiChatResponse {
  readonly model: string;
  readonly choices: readonly { readonly message: { readonly content: string } }[];
  readonly usage?: { readonly prompt_tokens: number; readonly completion_tokens: number };
}

interface OpenAiStreamEvent {
  readonly choices: readonly { readonly delta: { readonly content?: string }; readonly finish_reason: string | null }[];
}
