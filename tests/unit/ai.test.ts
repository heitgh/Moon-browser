import { describe, it, expect, vi, beforeEach } from "vitest";
import { AiRouter } from "../../packages/ai/ai-router.js";
import { PageSummarizer } from "../../packages/ai/features/page-summarizer.js";
import { SmartSearch } from "../../packages/ai/features/smart-search.js";
import { WritingAssistant } from "../../packages/ai/features/writing-assistant.js";
import { ReadingSuggestions } from "../../packages/ai/features/reading-suggestions.js";
import type { AiProvider, AiCompletionResult, AiStreamChunk, AiMessage, AiCompletionOptions } from "../../packages/ai/provider.js";

// ---------------------------------------------------------------------------
// Mock provider
// ---------------------------------------------------------------------------

function makeProvider(
  id: string,
  available: boolean,
  responseText: string
): AiProvider {
  return {
    id,
    name: id,
    available,
    isAvailable: vi.fn().mockResolvedValue(available),
    complete: vi.fn().mockResolvedValue({
      text: responseText,
      model: id,
    } satisfies AiCompletionResult),
    async *stream(): AsyncIterable<AiStreamChunk> {
      yield { delta: responseText, done: false };
      yield { delta: "", done: true };
    },
  };
}

// ---------------------------------------------------------------------------
// AiRouter
// ---------------------------------------------------------------------------

describe("AiRouter — seleção de provider", () => {
  it("usa o primeiro provider disponível na ordem de prioridade", async () => {
    const p1 = makeProvider("p1", false, "");
    const p2 = makeProvider("p2", true, "ok");
    const router = new AiRouter([p1, p2]);
    const result = await router.complete([{ role: "user", content: "oi" }]);
    expect(result.model).toBe("p2");
  });

  it("lança erro quando nenhum provider está disponível", async () => {
    const p1 = makeProvider("p1", false, "");
    const router = new AiRouter([p1]);
    await expect(router.complete([{ role: "user", content: "oi" }])).rejects.toThrow(
      /provider/i
    );
  });

  it("prefere o provider solicitado se disponível", async () => {
    const p1 = makeProvider("p1", true, "from-p1");
    const p2 = makeProvider("p2", true, "from-p2");
    const router = new AiRouter([p1, p2]);
    const result = await router.complete(
      [{ role: "user", content: "oi" }],
      { preferProvider: "p2" }
    );
    expect(result.model).toBe("p2");
  });

  it("cai no próximo da lista se o preferido não estiver disponível", async () => {
    const p1 = makeProvider("p1", true, "from-p1");
    const p2 = makeProvider("p2", false, "");
    const router = new AiRouter([p1, p2]);
    const result = await router.complete(
      [{ role: "user", content: "oi" }],
      { preferProvider: "p2" }
    );
    expect(result.model).toBe("p1");
  });

  it("lista os providers na ordem de prioridade", () => {
    const p1 = makeProvider("a", true, "");
    const p2 = makeProvider("b", true, "");
    const router = new AiRouter([p1, p2]);
    expect(router.providers.map(p => p.id)).toEqual(["a", "b"]);
  });

  it("stream delega ao provider resolvido", async () => {
    const p1 = makeProvider("p1", true, "delta");
    const router = new AiRouter([p1]);
    const chunks: AiStreamChunk[] = [];
    for await (const chunk of router.stream([{ role: "user", content: "oi" }])) {
      chunks.push(chunk);
    }
    expect(chunks.some(c => c.delta === "delta")).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// PageSummarizer
// ---------------------------------------------------------------------------

describe("PageSummarizer", () => {
  it("retorna resumo e pontos-chave do texto da resposta", async () => {
    const text =
      "Este é um resumo da página.\n• Ponto um\n• Ponto dois\n• Ponto três";
    const router = new AiRouter([makeProvider("p1", true, text)]);
    const summarizer = new PageSummarizer(router);
    const result = await summarizer.summarize({
      url: "https://example.com",
      title: "Título",
      text: "Conteúdo longo aqui",
    });
    expect(result.summary).toContain("resumo");
    expect(result.keyPoints).toHaveLength(3);
    expect(result.keyPoints[0]).toBe("Ponto um");
  });

  it("calcula tempo de leitura com base no tamanho do texto", async () => {
    const router = new AiRouter([makeProvider("p1", true, "resumo")]);
    const summarizer = new PageSummarizer(router);
    const manyWords = Array(500).fill("palavra").join(" ");
    const result = await summarizer.summarize({
      url: "https://example.com",
      title: "T",
      text: manyWords,
    });
    expect(result.readingTimeMinutes).toBeGreaterThanOrEqual(2);
  });

  it("retorna pelo menos 1 minuto para textos curtos", async () => {
    const router = new AiRouter([makeProvider("p1", true, "ok")]);
    const summarizer = new PageSummarizer(router);
    const result = await summarizer.summarize({
      url: "https://example.com",
      title: "T",
      text: "Curto",
    });
    expect(result.readingTimeMinutes).toBeGreaterThanOrEqual(1);
  });
});

// ---------------------------------------------------------------------------
// SmartSearch
// ---------------------------------------------------------------------------

describe("SmartSearch", () => {
  const history = [
    { url: "https://a.com", title: "Artigo sobre TypeScript", visitedAt: 1 },
    { url: "https://b.com", title: "Tutorial de Vitest", visitedAt: 2 },
    { url: "https://c.com", title: "Notícias de hoje", visitedAt: 3 },
  ];

  it("retorna resultados quando o LLM devolve JSON válido", async () => {
    const json = JSON.stringify([
      { index: 0, relevance: 0.9, reason: "Muito relevante" },
      { index: 1, relevance: 0.7, reason: "Relevante" },
    ]);
    const router = new AiRouter([makeProvider("p1", true, json)]);
    const search = new SmartSearch(router);
    const results = await search.search("typescript", history);
    expect(results).toHaveLength(2);
    expect(results[0]!.relevance).toBeGreaterThan(results[1]!.relevance);
  });

  it("retorna [] quando query está vazia", async () => {
    const router = new AiRouter([makeProvider("p1", true, "[]")]);
    const search = new SmartSearch(router);
    expect(await search.search("", history)).toHaveLength(0);
  });

  it("retorna [] quando histórico está vazio", async () => {
    const router = new AiRouter([makeProvider("p1", true, "[]")]);
    const search = new SmartSearch(router);
    expect(await search.search("algo", [])).toHaveLength(0);
  });

  it("retorna [] quando o LLM devolve JSON inválido", async () => {
    const router = new AiRouter([makeProvider("p1", true, "não é json")]);
    const search = new SmartSearch(router);
    const results = await search.search("algo", history);
    expect(results).toHaveLength(0);
  });

  it("clipa relevância para o intervalo [0, 1]", async () => {
    const json = JSON.stringify([{ index: 0, relevance: 2.5, reason: "alto" }]);
    const router = new AiRouter([makeProvider("p1", true, json)]);
    const search = new SmartSearch(router);
    const results = await search.search("algo", history);
    expect(results[0]!.relevance).toBeLessThanOrEqual(1);
  });
});

// ---------------------------------------------------------------------------
// WritingAssistant
// ---------------------------------------------------------------------------

describe("WritingAssistant", () => {
  it("retorna o texto melhorado", async () => {
    const router = new AiRouter([makeProvider("p1", true, "Texto melhorado.")]);
    const assistant = new WritingAssistant(router);
    const result = await assistant.process({ text: "texto ruim", action: "improve" });
    expect(result.improved).toBe("Texto melhorado.");
    expect(result.original).toBe("texto ruim");
  });

  it("extrai nota quando o LLM inclui uma linha de nota", async () => {
    const response = "Texto corrigido.\nNota: Uma palavra foi alterada.";
    const router = new AiRouter([makeProvider("p1", true, response)]);
    const assistant = new WritingAssistant(router);
    const result = await assistant.process({ text: "txt", action: "fix-grammar" });
    expect(result.improved).toBe("Texto corrigido.");
    expect(result.explanation).toBe("Uma palavra foi alterada.");
  });

  it("passa targetLanguage para a instrução de tradução", async () => {
    let capturedMessages: readonly AiMessage[] = [];
    const provider: AiProvider = {
      id: "spy",
      name: "spy",
      available: true,
      isAvailable: vi.fn().mockResolvedValue(true),
      complete: vi.fn().mockImplementation(async (msgs: readonly AiMessage[], _opts?: AiCompletionOptions) => {
        capturedMessages = msgs;
        return { text: "translated", model: "spy" } satisfies AiCompletionResult;
      }),
      async *stream(): AsyncIterable<AiStreamChunk> { yield { delta: "", done: true }; },
    };
    const router = new AiRouter([provider]);
    const assistant = new WritingAssistant(router);
    await assistant.process({ text: "hello", action: "translate", targetLanguage: "Português" });
    const content = capturedMessages[0]!.content;
    expect(content).toContain("Português");
  });
});

// ---------------------------------------------------------------------------
// ReadingSuggestions
// ---------------------------------------------------------------------------

describe("ReadingSuggestions", () => {
  it("retorna sugestões quando o LLM devolve JSON válido", async () => {
    const json = JSON.stringify([
      { title: "Artigo X", url: "https://x.com", reason: "Relacionado", type: "related-topic" },
      { title: "Artigo Y", reason: "Aprofundamento", type: "deeper-read" },
    ]);
    const router = new AiRouter([makeProvider("p1", true, json)]);
    const suggestions = new ReadingSuggestions(router);
    const result = await suggestions.suggest({
      currentUrl: "https://example.com",
      currentTitle: "Título",
      currentText: "Conteúdo",
      recentHistory: [],
    });
    expect(result).toHaveLength(2);
    expect(result[0]!.type).toBe("related-topic");
    expect(result[1]!.url).toBeUndefined();
  });

  it("filtra entradas com type inválido", async () => {
    const json = JSON.stringify([
      { title: "Bom", reason: "ok", type: "deeper-read" },
      { title: "Ruim", reason: "nope", type: "tipo-invalido" },
    ]);
    const router = new AiRouter([makeProvider("p1", true, json)]);
    const suggestions = new ReadingSuggestions(router);
    const result = await suggestions.suggest({
      currentUrl: "https://example.com",
      currentTitle: "T",
      currentText: "C",
      recentHistory: [],
    });
    expect(result).toHaveLength(1);
    expect(result[0]!.type).toBe("deeper-read");
  });

  it("retorna [] quando o LLM devolve JSON inválido", async () => {
    const router = new AiRouter([makeProvider("p1", true, "não é json")]);
    const suggestions = new ReadingSuggestions(router);
    const result = await suggestions.suggest({
      currentUrl: "https://x.com",
      currentTitle: "T",
      currentText: "C",
      recentHistory: [],
    });
    expect(result).toHaveLength(0);
  });
});
