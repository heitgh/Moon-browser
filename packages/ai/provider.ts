export interface AiMessage {
  readonly role: "user" | "assistant" | "system";
  readonly content: string;
}

export interface AiCompletionOptions {
  readonly model?: string;
  readonly maxTokens?: number;
  readonly temperature?: number;
  readonly systemPrompt?: string;
  readonly signal?: AbortSignal;
}

export interface AiCompletionResult {
  readonly text: string;
  readonly inputTokens?: number;
  readonly outputTokens?: number;
  readonly model: string;
}

export interface AiStreamChunk {
  readonly delta: string;
  readonly done: boolean;
}

export interface AiProvider {
  readonly id: string;
  readonly name: string;
  readonly available: boolean;

  complete(
    messages: readonly AiMessage[],
    options?: AiCompletionOptions
  ): Promise<AiCompletionResult>;

  stream(
    messages: readonly AiMessage[],
    options?: AiCompletionOptions
  ): AsyncIterable<AiStreamChunk>;

  isAvailable(): Promise<boolean>;
}
