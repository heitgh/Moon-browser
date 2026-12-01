import type { AiRouter } from "../ai-router.js";

export interface PageSummaryInput {
  readonly url: string;
  readonly title: string;
  readonly text: string;
  readonly language?: string;
}

export interface PageSummaryResult {
  readonly summary: string;
  readonly keyPoints: readonly string[];
  readonly readingTimeMinutes: number;
  readonly provider: string;
}

const SYSTEM = `Você é um assistente de leitura embutido num navegador web.
Recebe o texto de uma página e fornece:
1. Um resumo conciso (máximo 3 parágrafos)
2. Lista dos pontos-chave (máximo 5 itens, cada um começa com "•")
Responda sempre no idioma da página. Seja objetivo e factual.`;

export class PageSummarizer {
  constructor(private readonly router: AiRouter) {}

  async summarize(
    input: PageSummaryInput,
    signal?: AbortSignal
  ): Promise<PageSummaryResult> {
    const truncated = input.text.slice(0, 8000);
    const wordCount = truncated.split(/\s+/).length;
    const readingTimeMinutes = Math.max(1, Math.round(wordCount / 200));

    const result = await this.router.complete(
      [
        {
          role: "user",
          content: `Título: ${input.title}\nURL: ${input.url}\n\n${truncated}`,
        },
      ],
      { systemPrompt: SYSTEM, maxTokens: 512, signal }
    );

    const lines = result.text.split("\n").map(l => l.trim()).filter(Boolean);
    const keyPoints = lines
      .filter(l => l.startsWith("•"))
      .map(l => l.slice(1).trim());

    const summaryLines = lines.filter(l => !l.startsWith("•"));
    const summary = summaryLines.join(" ").trim() || result.text.trim();

    return {
      summary,
      keyPoints,
      readingTimeMinutes,
      provider: result.model,
    };
  }
}
