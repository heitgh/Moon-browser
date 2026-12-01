import type { AiRouter } from "../ai-router.js";

export interface HistoryEntry {
  readonly url: string;
  readonly title: string;
  readonly visitedAt: number;
}

export interface SmartSearchResult {
  readonly entry: HistoryEntry;
  readonly relevance: number;
  readonly reason: string;
}

const SYSTEM = `Você é um assistente de busca semântica no histórico de navegação.
Recebe uma query do usuário e uma lista de URLs visitadas (título + URL).
Retorne as entradas mais relevantes no formato JSON:
[{"index": <número>, "relevance": <0-1>, "reason": "<motivo curto>"}]
Ordene do mais relevante ao menos. Máximo 5 resultados. Sem explicações fora do JSON.`;

export class SmartSearch {
  constructor(private readonly router: AiRouter) {}

  async search(
    query: string,
    history: readonly HistoryEntry[],
    signal?: AbortSignal
  ): Promise<readonly SmartSearchResult[]> {
    if (!query.trim() || history.length === 0) return [];

    const slice = history.slice(0, 50);
    const listText = slice
      .map((e, i) => `${i}. ${e.title} — ${e.url}`)
      .join("\n");

    const result = await this.router.complete(
      [{ role: "user", content: `Query: "${query}"\n\nHistórico:\n${listText}` }],
      { systemPrompt: SYSTEM, maxTokens: 256, temperature: 0.1, signal }
    );

    try {
      const matches = JSON.parse(result.text.trim()) as Array<{
        index: number;
        relevance: number;
        reason: string;
      }>;

      return matches
        .filter(m => m.index >= 0 && m.index < slice.length)
        .map(m => ({
          entry: slice[m.index]!,
          relevance: Math.min(1, Math.max(0, m.relevance)),
          reason: m.reason,
        }))
        .sort((a, b) => b.relevance - a.relevance);
    } catch {
      return [];
    }
  }
}
