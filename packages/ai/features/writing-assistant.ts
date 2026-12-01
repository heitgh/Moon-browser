import type { AiRouter } from "../ai-router.js";

export type WritingAction =
  | "improve"
  | "shorten"
  | "expand"
  | "fix-grammar"
  | "translate"
  | "tone-formal"
  | "tone-casual";

export interface WritingInput {
  readonly text: string;
  readonly action: WritingAction;
  readonly targetLanguage?: string;
  readonly context?: string;
}

export interface WritingResult {
  readonly original: string;
  readonly improved: string;
  readonly explanation?: string;
  readonly provider: string;
}

const ACTION_PROMPTS: Record<WritingAction, string> = {
  improve: "Melhore este texto mantendo o tom e o sentido originais.",
  shorten: "Encurte este texto preservando as informações essenciais.",
  expand: "Expanda este texto com mais detalhes e exemplos relevantes.",
  "fix-grammar": "Corrija erros gramaticais e ortográficos sem alterar o estilo.",
  translate: "Traduza para o idioma indicado de forma natural.",
  "tone-formal": "Reescreva num tom mais formal e profissional.",
  "tone-casual": "Reescreva de forma mais casual e conversacional.",
};

const SYSTEM = `Você é um assistente de escrita embutido num navegador.
Recebe um texto e uma instrução. Responda com o texto melhorado diretamente,
sem prefácios como "Aqui está:" ou "Resultado:".
Se necessário, adicione uma linha em branco seguida de "Nota: <explicação curta>".`;

export class WritingAssistant {
  constructor(private readonly router: AiRouter) {}

  async process(
    input: WritingInput,
    signal?: AbortSignal
  ): Promise<WritingResult> {
    const instruction = ACTION_PROMPTS[input.action];
    const translationSuffix =
      input.action === "translate" && input.targetLanguage
        ? ` Idioma alvo: ${input.targetLanguage}.`
        : "";
    const contextLine = input.context
      ? `\nContexto da página: ${input.context.slice(0, 200)}`
      : "";

    const userMessage = `${instruction}${translationSuffix}${contextLine}\n\n---\n${input.text}`;

    const result = await this.router.complete(
      [{ role: "user", content: userMessage }],
      { systemPrompt: SYSTEM, maxTokens: 1024, signal }
    );

    const parts = result.text.split(/\nNota:\s*/i);
    const improved = (parts[0] ?? result.text).trim();
    const explanation = parts[1]?.trim();

    return {
      original: input.text,
      improved,
      explanation,
      provider: result.model,
    };
  }
}
