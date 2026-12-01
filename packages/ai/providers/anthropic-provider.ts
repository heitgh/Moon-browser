import type {
  AiCompletionOptions,
  AiCompletionResult,
  AiMessage,
  AiProvider,
  AiStreamChunk,
} from "../provider.js";

export interface AnthropicProviderConfig {
  readonly apiKey: string;
  readonly defaultModel?: string;
  readonly baseUrl?: string;
}

const DEFAULT_MODEL = "claude-haiku-5-5";
const DEFAULT_BASE_URL = "https://api.anthropic.com";
const API_VERSION = "2023-06-01";

export class AnthropicProvider implements AiProvider {
  readonly id = "anthropic";
  readonly name = "Anthropic Claude";
  #available = true;

  constructor(private readonly config: AnthropicProviderConfig) {}

  get available(): boolean {
    return this.#available;
  }

  async isAvailable(): Promise<boolean> {
    if (!this.config.apiKey) {
      this.#available = false;
      return false;
    }
    this.#available = true;
    return true;
  }

  async complete(
    messages: readonly AiMessage[],
    options: AiCompletionOptions = {}
  ): Promise<AiCompletionResult> {
    const model = options.model ?? this.config.defaultModel ?? DEFAULT_MODEL;
    const baseUrl = this.config.baseUrl ?? DEFAULT_BASE_URL;

    const body = this.#buildBody(messages, options, model);
    const response = await fetch(`${baseUrl}/v1/messages`, {
      method: "POST",
      headers: this.#headers(),
      body: JSON.stringify(body),
      signal: options.signal,
    });

    if (!response.ok) {
      const err = await response.text().catch(() => response.statusText);
      throw new Error(`Anthropic API error ${response.status}: ${err}`);
    }

    const data = await response.json() as AnthropicResponse;
    const text = data.content
      .filter((block): block is AnthropicTextBlock => block.type === "text")
      .map(block => block.text)
      .join("");

    return {
      text,
      inputTokens: data.usage?.input_tokens,
      outputTokens: data.usage?.output_tokens,
      model: data.model,
    };
  }

  async *stream(
    messages: readonly AiMessage[],
    options: AiCompletionOptions = {}
  ): AsyncIterable<AiStreamChunk> {
    const model = options.model ?? this.config.defaultModel ?? DEFAULT_MODEL;
    const baseUrl = this.config.baseUrl ?? DEFAULT_BASE_URL;

    const body = { ...this.#buildBody(messages, options, model), stream: true };
    const response = await fetch(`${baseUrl}/v1/messages`, {
      method: "POST",
      headers: this.#headers(),
      body: JSON.stringify(body),
      signal: options.signal,
    });

    if (!response.ok || !response.body) {
      const err = await response.text().catch(() => response.statusText);
      throw new Error(`Anthropic stream error ${response.status}: ${err}`);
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
          const chunk = this.#parseSseLine(line);
          if (chunk) yield chunk;
        }
      }
    } finally {
      reader.releaseLock();
    }

    yield { delta: "", done: true };
  }

  #buildBody(
    messages: readonly AiMessage[],
    options: AiCompletionOptions,
    model: string
  ): Record<string, unknown> {
    const system = options.systemPrompt;
    const apiMessages = messages
      .filter(m => m.role !== "system")
      .map(m => ({ role: m.role, content: m.content }));

    return {
      model,
      max_tokens: options.maxTokens ?? 1024,
      ...(system ? { system } : {}),
      ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
      messages: apiMessages,
    };
  }

  #headers(): Record<string, string> {
    return {
      "Content-Type": "application/json",
      "x-api-key": this.config.apiKey,
      "anthropic-version": API_VERSION,
    };
  }

  #parseSseLine(line: string): AiStreamChunk | null {
    if (!line.startsWith("data: ")) return null;
    const data = line.slice(6).trim();
    if (data === "[DONE]") return { delta: "", done: true };
    try {
      const event = JSON.parse(data) as AnthropicStreamEvent;
      if (
        event.type === "content_block_delta" &&
        event.delta?.type === "text_delta"
      ) {
        return { delta: event.delta.text, done: false };
      }
      if (event.type === "message_stop") {
        return { delta: "", done: true };
      }
    } catch {
      // malformed line — skip
    }
    return null;
  }
}

// ---------------------------------------------------------------------------
// Internal response types (not exported)
// ---------------------------------------------------------------------------

interface AnthropicTextBlock {
  readonly type: "text";
  readonly text: string;
}

interface AnthropicResponse {
  readonly model: string;
  readonly content: Array<{ type: string } | AnthropicTextBlock>;
  readonly usage?: { readonly input_tokens: number; readonly output_tokens: number };
}

interface AnthropicStreamEvent {
  readonly type: string;
  readonly delta?: { readonly type: string; readonly text: string };
}
