/**
 * Varredura de marcas de terceiros (teste #9 do plano, e regra inviolável: o
 * Moon não copia marca de concorrente). Núcleo puro, para ter teste e para o
 * runner que varre o repositório só precisar ler arquivos.
 *
 * É lista de bloqueio com exceções nominativas: detectar um perfil do Vivaldi
 * para importar favoritos, ou comparar navegadores na documentação, é uso
 * legítimo. Cada exceção é explícita (caminho + motivo), nunca um "ignore tudo".
 *
 * Fora daqui, de propósito: `chrome`/`chromium` não são marca a esconder — o
 * Moon É Electron+Chromium, e `chrome-extension://`, `process.versions.chrome` e
 * afins são estruturais. E "zen" sozinho é o nome do modo Zen do próprio Moon
 * (código próprio), então só "zen browser" como frase é marca de terceiro.
 */

export interface BrandRule {
  /** Nome legível do termo (para o relatório). */
  readonly label: string;
  /** Regex sem flags. Case-insensitive por padrão. */
  readonly pattern: string;
  /**
   * Casar respeitando maiúsculas. Para nomes que também são palavras comuns em
   * português — "opera" é substring de "operação", "operar" —, exigir o nome de
   * produto capitalizado (`Opera`) corta o grosso dos falsos positivos.
   */
  readonly caseSensitive?: boolean;
}

export interface BrandAllow {
  /** Trecho do caminho onde o uso é legítimo (substring, barras normais). */
  readonly pathIncludes: string;
  /** Limita a exceção a um termo; ausente cobre qualquer termo nesse caminho. */
  readonly label?: string;
  readonly reason: string;
}

export interface BrandFile {
  readonly path: string;
  readonly content: string;
}

export interface BrandHit {
  readonly path: string;
  readonly line: number;
  readonly label: string;
  readonly match: string;
  readonly excerpt: string;
  readonly allowed: boolean;
  readonly reason?: string;
}

/** Marcas de concorrentes. Conservador: só nomes de produto inequívocos. */
export const DEFAULT_BRAND_RULES: readonly BrandRule[] = [
  { label: "vivaldi", pattern: "vivaldi" },
  { label: "brave", pattern: "\\bbrave\\b" },
  // `\b` é ASCII: `\bOpera\b` casaria "Operação" ("ç" não é \w), quebrando o
  // gate em palavra portuguesa. Lookarounds de letra Unicode (flag `u`) exigem
  // que não haja letra antes nem depois — "Operação" não casa, "Opera" sim.
  { label: "opera", pattern: "(?<!\\p{L})Opera(?!\\p{L})", caseSensitive: true },
  { label: "arc-browser", pattern: "\\barc browser\\b" },
  { label: "zen-browser", pattern: "\\bzen browser\\b" },
  { label: "chrome-web-store", pattern: "chrome web store" }
];

function normalizePath(path: string): string {
  return path.replace(/\\/g, "/");
}

function findAllow(path: string, label: string, allow: readonly BrandAllow[]): BrandAllow | undefined {
  const p = normalizePath(path);
  return allow.find(entry => p.includes(normalizePath(entry.pathIncludes)) && (!entry.label || entry.label === label));
}

/** Varre arquivos e devolve cada ocorrência, marcada como permitida ou não. */
export function scanContent(
  files: readonly BrandFile[],
  rules: readonly BrandRule[] = DEFAULT_BRAND_RULES,
  allow: readonly BrandAllow[] = []
): readonly BrandHit[] {
  const hits: BrandHit[] = [];
  for (const file of files) {
    const lines = file.content.split(/\r?\n/);
    lines.forEach((text, index) => {
      for (const rule of rules) {
        const regex = new RegExp(rule.pattern, rule.caseSensitive ? "gu" : "igu");
        let match: RegExpExecArray | null;
        while ((match = regex.exec(text)) !== null) {
          const entry = findAllow(file.path, rule.label, allow);
          hits.push({
            path: file.path,
            line: index + 1,
            label: rule.label,
            match: match[0],
            excerpt: text.trim().slice(0, 160),
            allowed: Boolean(entry),
            ...(entry ? { reason: entry.reason } : {})
          });
          if (match.index === regex.lastIndex) regex.lastIndex += 1;
        }
      }
    });
  }
  return hits;
}

/** Nome de arquivo com marca de concorrente é violação — salvo exceção explícita. */
export function scanFilenames(
  paths: readonly string[],
  rules: readonly BrandRule[] = DEFAULT_BRAND_RULES,
  allow: readonly BrandAllow[] = []
): readonly BrandHit[] {
  const hits: BrandHit[] = [];
  for (const path of paths) {
    const base = normalizePath(path).split("/").pop() ?? path;
    for (const rule of rules) {
      const match = new RegExp(rule.pattern, rule.caseSensitive ? "u" : "iu").exec(base);
      if (!match) continue;
      const entry = findAllow(path, rule.label, allow);
      hits.push({ path, line: 0, label: rule.label, match: match[0], excerpt: base, allowed: Boolean(entry), ...(entry ? { reason: entry.reason } : {}) });
    }
  }
  return hits;
}

/** Só as ocorrências não permitidas — o que faria o build falhar. */
export function violations(hits: readonly BrandHit[]): readonly BrandHit[] {
  return hits.filter(hit => !hit.allowed);
}
