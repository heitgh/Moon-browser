import type { AiRouter } from "../ai-router.js";

export interface ReadingSuggestionInput {
  readonly currentUrl: string;
  readonly currentTitle: string;
  readonly currentText: string;
  readonly recentHistory: readonly { url: string; title: string }[];
}

export interface ReadingSuggestion {
  readonly title: string;
  readonly url?: string;
  readonly reason: string;
  readonly type: "related-topic" | "deeper-read" | "opposite-view" | "next-step";
}

const SYSTEM = `Você é um assistente de leitura embutido num navegador.
Com base na página atual e no histórico recente, sugira leituras complementares.
Responda APENAS em JSON com até 4 sugestões:
[{"title": "...", "url": "...", "reason": "...", "type": "related-topic|deeper-read|opposite-view|next-step"}]
Se não souber uma URL concreta, omita o campo "url". Sem texto fora do JSON.`;

export class ReadingSuggestions {
  constructor(private readonly router: AiRouter) {}

  async suggest(
    input: ReadingSuggestionInput,
    signal?: AbortSignal
  ): Promise<readonly ReadingSuggestion[]> {
    const truncatedText = input.currentText.slice(0, 3000);
    const historyText = input.recentHistory
      .slice(0, 10)
      .map(h => `- ${h.title}: ${h.url}`)
      .join("\n");

    const userMessage = [
      `Página atual: ${input.currentTitle}`,
      `URL: ${input.currentUrl}`,
      ``,
      `Trecho do conteúdo:`,
      truncatedText,
      ``,
      `Histórico recente:`,
      historyText || "(vazio)",
    ].join("\n");

    const result = await this.router.complete(
      [{ role: "user", content: userMessage }],
      { systemPrompt: SYSTEM, maxTokens: 400, temperature: 0.4, signal }
    );

    try {
      const raw = JSON.parse(result.text.trim()) as ReadingSuggestion[];
      return raw.filter(
        s =>
          typeof s.title === "string" &&
          typeof s.reason === "string" &&
          ["related-topic", "deeper-read", "opposite-view", "next-step"].includes(s.type)
      );
    } catch {
      return [];
    }
  }
}
