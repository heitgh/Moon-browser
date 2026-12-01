/**
 * Settings schema for AI providers.
 * Ollama (local) is the default bundled provider — no key required.
 * Other providers require an API key stored here.
 */

export type AiProviderId = "ollama" | "anthropic" | "openai" | "openai-compatible";

export interface AiProviderConfig {
  readonly id: AiProviderId;
  readonly enabled: boolean;
  /** Ollama: base URL override. Others: ignored. */
  readonly baseUrl?: string;
  /** API key for cloud providers. Never stored in plaintext in production — use a secret store. */
  readonly apiKey?: string;
  /** Display name override */
  readonly label?: string;
  /** Priority: lower number = higher priority (0 = use first) */
  readonly priority: number;
}

export interface AiSettings {
  /** Whether the AI features are enabled by the user */
  readonly enabled: boolean;
  /** Provider configurations, ordered by priority */
  readonly providers: readonly AiProviderConfig[];
}

export const DEFAULT_AI_SETTINGS: AiSettings = {
  enabled: false,
  providers: [
    { id: "ollama", enabled: true, priority: 0, baseUrl: "http://localhost:11434" },
    { id: "anthropic", enabled: false, priority: 1 },
    { id: "openai", enabled: false, priority: 2 },
  ],
};

/** Returns a copy of settings with the given provider config updated or added. */
export function updateProvider(settings: AiSettings, config: AiProviderConfig): AiSettings {
  const existing = settings.providers.findIndex(p => p.id === config.id);
  const providers = [...settings.providers];
  if (existing >= 0) providers[existing] = config;
  else providers.push(config);
  providers.sort((a, b) => a.priority - b.priority);
  return { ...settings, providers };
}

/** Returns whether Ollama is the only provider configured (bundled mode). */
export function isBundledOnlyMode(settings: AiSettings): boolean {
  return settings.providers.filter(p => p.enabled && p.id !== "ollama").length === 0;
}
