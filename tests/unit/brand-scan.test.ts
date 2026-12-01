import { expect, it } from "vitest";
import { scanContent, scanFilenames, violations, DEFAULT_BRAND_RULES, type BrandFile } from "../../packages/brand-scan/scan.js";

const f = (path: string, content: string): BrandFile => ({ path, content });

it("flags a competitor product name in content", () => {
  const hits = scanContent([f("ui/x.ts", 'const skin = "estilo do Vivaldi";')]);
  expect(hits.map(h => h.label)).toContain("vivaldi");
  expect(hits[0]!.line).toBe(1);
  expect(violations(hits)).toHaveLength(1);
});

it("does not flag chrome or chromium — the Moon is built on them", () => {
  const hits = scanContent([f("x.ts", 'process.versions.chrome; "chrome-extension://abc"; import chromium;')]);
  expect(hits).toHaveLength(0);
});

it("does not flag the Moon's own zen mode, only 'zen browser' as a phrase", () => {
  expect(scanContent([f("ui/zen/zen-mode.ts", "class ZenMode { toggleZen() {} }")])).toHaveLength(0);
  const phrase = scanContent([f("docs/x.md", "parecido com o Zen Browser")]);
  expect(phrase.map(h => h.label)).toContain("zen-browser");
});

it("does not flag the English word 'arc', only 'arc browser'", () => {
  expect(scanContent([f("x.ts", "context.arc(0,0,10,0,6.28); const arctan = 1;")])).toHaveLength(0);
  expect(scanContent([f("x.ts", "como o Arc Browser faz")]).map(h => h.label)).toContain("arc-browser");
});

it("marks a hit as allowed when an explicit nominative exception covers it", () => {
  const allow = [{ pathIncludes: "browser-profile-import", label: "vivaldi", reason: "detecção de perfil para importar favoritos" }];
  const hits = scanContent(
    [f("apps/.../browser-profile-import.ts", 'const dir = "Vivaldi/User Data";')],
    DEFAULT_BRAND_RULES,
    allow
  );
  expect(hits).toHaveLength(1);
  expect(hits[0]!.allowed).toBe(true);
  expect(hits[0]!.reason).toContain("importar favoritos");
  expect(violations(hits)).toHaveLength(0);
});

it("an exception is scoped: it does not excuse the same term elsewhere", () => {
  const allow = [{ pathIncludes: "browser-profile-import", label: "vivaldi", reason: "import" }];
  const hits = scanContent(
    [f("ui/toolbar.ts", 'copiei o visual do Vivaldi')],
    DEFAULT_BRAND_RULES,
    allow
  );
  expect(violations(hits)).toHaveLength(1); // outro caminho: nao coberto
});

it("an exception scoped to one term does not excuse a different brand in that path", () => {
  const allow = [{ pathIncludes: "import", label: "vivaldi", reason: "x" }];
  const hits = scanContent([f("import/x.ts", "Brave e Vivaldi")], DEFAULT_BRAND_RULES, allow);
  const porMarca = Object.fromEntries(hits.map(h => [h.label, h.allowed]));
  expect(porMarca["vivaldi"]).toBe(true);
  expect(porMarca["brave"]).toBe(false);
});

it("flags a competitor brand in a filename regardless of content", () => {
  const hits = scanFilenames(["assets/icons/brave-logo.svg", "ui/toolbar.ts"]);
  expect(hits).toHaveLength(1);
  expect(hits[0]!.label).toBe("brave");
});

it("finds multiple occurrences on the same line", () => {
  const hits = scanContent([f("x.md", "Vivaldi, Brave e Opera")]);
  expect(hits.map(h => h.label).sort()).toEqual(["brave", "opera", "vivaldi"]);
});

it("does not flag Portuguese words that merely start with 'Opera'", () => {
  // Regressao alta: \b ASCII casava "Operação"/"Operações". Lookaround Unicode.
  for (const texto of ["Operação concluída", "Operações de rede", "Operar o app", "cooperação"]) {
    expect(scanContent([f("x.ts", texto)]).map(h => h.label), texto).not.toContain("opera");
  }
  // mas o navegador Opera, como palavra, ainda e pego
  expect(scanContent([f("x.md", "o Opera faz isso")]).map(h => h.label)).toContain("opera");
  expect(scanContent([f("x.md", "Vivaldi e Opera")]).map(h => h.label)).toContain("opera");
});

it("lets an explicit exception cover a brand in a filename", () => {
  const allow = [{ pathIncludes: "fixtures/import", label: "vivaldi", reason: "fixture de importação" }];
  const hits = scanFilenames(["tests/fixtures/import/vivaldi-profile.json", "assets/brave-logo.svg"], undefined, allow);
  const byLabel = Object.fromEntries(hits.map(h => [h.label, h.allowed]));
  expect(byLabel["vivaldi"]).toBe(true);  // coberto
  expect(byLabel["brave"]).toBe(false);   // não coberto
});
