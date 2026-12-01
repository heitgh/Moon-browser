import { expect, it } from "vitest";
import { buildOmniboxSuggestions, looksLikeUrl, type OmniboxSources } from "../../packages/omnibox/suggestions.js";

const fontes = (over: Partial<OmniboxSources> = {}): OmniboxSources => ({
  history: [],
  bookmarks: [],
  commands: [],
  searchEngineLabel: "DuckDuckGo",
  ...over
});

const kinds = (query: string, sources: OmniboxSources) =>
  buildOmniboxSuggestions(query, sources).map(s => s.kind);

it("returns nothing for an empty or blank query", () => {
  expect(buildOmniboxSuggestions("", fontes())).toEqual([]);
  expect(buildOmniboxSuggestions("   ", fontes())).toEqual([]);
});

it("offers a search as the first line for words", () => {
  const [primeira] = buildOmniboxSuggestions("receita de pão", fontes());
  expect(primeira).toMatchObject({ kind: "search", value: "receita de pão", subtitle: "Buscar no DuckDuckGo" });
});

it("offers navigation as the first line for something that looks like an address", () => {
  const [primeira] = buildOmniboxSuggestions("example.com", fontes());
  expect(primeira).toMatchObject({ kind: "navigate", value: "example.com" });
});

it("tells an address from a search phrase", () => {
  // O ponto central: uma frase com espaco nunca vira navegacao.
  expect(looksLikeUrl("example.com")).toBe(true);
  expect(looksLikeUrl("https://example.com/a?b=c")).toBe(true);
  expect(looksLikeUrl("localhost:3000")).toBe(true);
  expect(looksLikeUrl("moon://settings")).toBe(true);
  expect(looksLikeUrl("receita de pão")).toBe(false);
  expect(looksLikeUrl("comprar bilhete")).toBe(false);
  expect(looksLikeUrl("banana")).toBe(false); // sem ponto, nao e dominio
});

it("suggests matching bookmarks and history, bookmarks first", () => {
  const sources = fontes({
    bookmarks: [{ title: "GitHub", url: "https://github.com/" }],
    history: [{ title: "GitHub Issues", url: "https://github.com/moon/issues" }]
  });
  const resultado = buildOmniboxSuggestions("github", sources);
  const kindsList = resultado.map(s => s.kind);
  expect(kindsList).toContain("bookmark");
  expect(kindsList).toContain("history");
  // O favorito aparece antes do historico.
  expect(kindsList.indexOf("bookmark")).toBeLessThan(kindsList.indexOf("history"));
});

it("does not list the same url twice when it is both a bookmark and in history", () => {
  const sources = fontes({
    bookmarks: [{ title: "GitHub", url: "https://github.com/" }],
    history: [{ title: "GitHub", url: "https://github.com/#top" }] // mesma URL, so fragmento
  });
  const urls = buildOmniboxSuggestions("github", sources).filter(s => s.kind === "bookmark" || s.kind === "history");
  expect(urls).toHaveLength(1);
  expect(urls[0]!.kind).toBe("bookmark");
});

it("requires every typed term to appear somewhere in the entry", () => {
  const sources = fontes({ history: [{ title: "GitHub Moon", url: "https://github.com/moon" }] });
  expect(kinds("github moon", sources)).toContain("history");
  expect(kinds("github gitlab", sources)).not.toContain("history"); // "gitlab" nao casa
});

it("ranks a prefix match above a mere substring match", () => {
  const sources = fontes({
    history: [
      { title: "Documentação da API", url: "https://ex.com/api" },
      { title: "API", url: "https://api.ex.com/" }
    ]
  });
  const historicos = buildOmniboxSuggestions("api", sources).filter(s => s.kind === "history");
  expect(historicos[0]!.title).toBe("API"); // comeca com o termo
});

it("matches commands by title and by keyword", () => {
  const sources = fontes({
    commands: [
      { id: "cmd:downloads", title: "Abrir downloads", keywords: ["baixados", "arquivos"] },
      { id: "cmd:settings", title: "Configurações", keywords: ["ajustes", "preferências"] }
    ]
  });
  const porTitulo = buildOmniboxSuggestions("downloads", sources).find(s => s.kind === "command");
  expect(porTitulo).toMatchObject({ commandId: "cmd:downloads" });
  const porPalavra = buildOmniboxSuggestions("ajustes", sources).find(s => s.kind === "command");
  expect(porPalavra).toMatchObject({ commandId: "cmd:settings" });
});

it("carries a command id but no navigable value", () => {
  const sources = fontes({ commands: [{ id: "cmd:downloads", title: "Abrir downloads" }] });
  const comando = buildOmniboxSuggestions("downloads", sources).find(s => s.kind === "command")!;
  expect(comando.commandId).toBe("cmd:downloads");
  expect(comando.value).toBeUndefined();
});

it("respects the per-source and overall caps", () => {
  const history = Array.from({ length: 20 }, (_, n) => ({ title: `Página moon ${n}`, url: `https://ex.com/moon/${n}` }));
  const resultado = buildOmniboxSuggestions("moon", fontes({ history }), { maxHistory: 4, max: 8 });
  expect(resultado.filter(s => s.kind === "history").length).toBeLessThanOrEqual(4);
  expect(resultado.length).toBeLessThanOrEqual(8);
});

it("is accent-insensitive in Portuguese", () => {
  const sources = fontes({ history: [{ title: "Configurações", url: "https://ex.com/config" }] });
  expect(kinds("configuracoes", sources)).toContain("history");
});

it("always keeps the direct action even when matches fill the list", () => {
  const history = Array.from({ length: 20 }, (_, n) => ({ title: `moon ${n}`, url: `https://ex.com/${n}` }));
  const resultado = buildOmniboxSuggestions("moon", fontes({ history }));
  expect(resultado[0]!.kind).toBe("search"); // a acao direta e sempre a primeira
});

it("classifies edge cases of looksLikeUrl the way the review probed", () => {
  // casos que o revisor levantou
  expect(looksLikeUrl("a.b")).toBe(true);           // host.tld minimo
  expect(looksLikeUrl("localhost")).toBe(true);
  expect(looksLikeUrl("127.0.0.1:8080")).toBe(true);
  expect(looksLikeUrl("http://x com espaço")).toBe(false); // espaco => busca
  expect(looksLikeUrl("about:blank")).toBe(false);  // vira busca (nao é web)
  expect(looksLikeUrl("foo bar")).toBe(false);
  expect(looksLikeUrl("banana")).toBe(false);
});
