/**
 * Varredura de marcas de terceiros no código-fonte (teste #9 do plano).
 *
 * **Modo relatório**, de propósito: gera o inventário em
 * `evidencias/scan-brand.md` e devolve 0. Virar portão que quebra o build exige
 * a lista de exceções curada com o usuário — há usos legítimos (detecção de
 * perfil para importar favoritos, comparações na documentação) que não podem
 * fazer o build falhar. Com `--gate`, sai com código ≠ 0 se houver violação não
 * permitida; sem ele, só relata.
 *
 * Rode com: `npx tsx scripts/development/scan-brand.ts [--gate]`
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { join, relative, extname } from "node:path";
import { scanContent, scanFilenames, violations, type BrandAllow, type BrandFile } from "../../packages/brand-scan/scan.js";

const ROOT = join(import.meta.dirname, "..", "..");
const IGNORE_DIRS = new Set(["node_modules", "dist", "release", "test-results", ".git", "prebuilds", ".cache", "playwright-report"]);
const EXTENSIONS = new Set([".ts", ".tsx", ".js", ".cjs", ".mjs", ".json", ".md", ".css", ".html", ".svg"]);

/** Exceções nominativas legítimas, curtas e comentadas. Ampliar com o usuário. */
const ALLOW: readonly BrandAllow[] = [
  { pathIncludes: "packages/brand-scan", reason: "o próprio scanner nomeia as marcas que procura" },
  { pathIncludes: "tests/unit/brand-scan", reason: "os testes do scanner" },
  { pathIncludes: "browser-profile-import", reason: "detecção de perfil de outro navegador para importar favoritos (uso nominativo)" },
  { pathIncludes: "docs/roadmap/compatibility", reason: "comparação de compatibilidade na documentação" }
];

function walk(dir: string, files: string[]): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") && entry.name !== ".gitattributes") { if (IGNORE_DIRS.has(entry.name)) continue; }
    const full = join(dir, entry.name);
    if (entry.isDirectory()) { if (!IGNORE_DIRS.has(entry.name)) walk(full, files); continue; }
    if (EXTENSIONS.has(extname(entry.name))) files.push(full);
  }
}

const absolutePaths: string[] = [];
walk(ROOT, absolutePaths);
const files: BrandFile[] = absolutePaths
  .filter(path => statSync(path).size < 2_000_000)
  .map(path => ({ path: relative(ROOT, path).replace(/\\/g, "/"), content: readFileSync(path, "utf8") }));

const contentHits = scanContent(files, undefined, ALLOW);
const nameHits = scanFilenames(files.map(f => f.path));
const allHits = [...contentHits, ...nameHits];
const toReview = violations(allHits);
const allowed = allHits.filter(hit => hit.allowed);

function group(hits: readonly typeof allHits[number][]): string {
  if (!hits.length) return "_(nenhuma)_\n";
  const byFile = new Map<string, typeof allHits[number][]>();
  for (const hit of hits) { const list = byFile.get(hit.path) ?? []; list.push(hit); byFile.set(hit.path, list); }
  return [...byFile].map(([path, list]) =>
    `- \`${path}\`\n${list.map(h => `  - L${h.line} **${h.label}** — \`${h.excerpt.slice(0, 100)}\`${h.reason ? ` _(permitido: ${h.reason})_` : ""}`).join("\n")}`
  ).join("\n") + "\n";
}

const report = `# Varredura de marcas de terceiros

- **Gerado:** ${new Date().toISOString().slice(0, 16).replace("T", " ")}
- **Arquivos varridos:** ${files.length}
- **Ocorrências:** ${allHits.length} · permitidas ${allowed.length} · **a revisar ${toReview.length}**

## A revisar (uso não coberto por exceção)

${group(toReview)}
## Permitidas por exceção nominativa

${group(allowed)}
## Ressalvas do scanner

- \`chrome\`/\`chromium\` ficam **fora** da busca: o Moon é Electron+Chromium.
- "zen" sozinho é o modo Zen do próprio Moon; só "zen browser" como frase conta.
- "arc" só conta em "arc browser"; "opera" só como \`Opera\` capitalizado
  (senão casaria "operação", "operar").
- Faltam ainda, para o portão de CI completo: strings do ASAR, metadados do
  instalador e hash de ícones/imagens — precisam do artefato empacotado.
`;

mkdirSync(join(ROOT, "..", "evidencias"), { recursive: true });
const out = process.argv.includes("--out")
  ? process.argv[process.argv.indexOf("--out") + 1]!
  : join(ROOT, "..", "evidencias", "scan-brand.md");
writeFileSync(out, report, "utf8");
console.log(`Varredura: ${files.length} arquivos, ${allHits.length} ocorrências, ${toReview.length} a revisar. Relatório: ${out}`);

if (process.argv.includes("--gate") && toReview.length > 0) {
  console.error(`FALHA: ${toReview.length} ocorrência(s) de marca de terceiro sem exceção.`);
  process.exit(1);
}
