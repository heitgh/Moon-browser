/**
 * Motor de sugestões da omnibox (B3).
 *
 * Função pura: recebe o que foi digitado e as fontes (histórico, favoritos,
 * comandos, buscador) e devolve uma lista ordenada. Fica fora da UI de
 * propósito — assim o ranking, a deduplicação e a decisão "isto é URL ou
 * busca?" têm teste sem DOM.
 *
 * Nota de fronteira com o bloco da barra de endereço (`syncAddress`): este
 * motor **lê** o texto, nunca escreve na omnibox. Quem escolhe uma sugestão
 * navega pelo mesmo caminho do Enter; andar pelas setas só muda o destaque.
 * Assim não se cria um segundo escritor do campo, que foi o defeito que o
 * commit da omnibox consertou.
 */

export type OmniboxSuggestionKind = "navigate" | "search" | "history" | "bookmark" | "command";

export interface OmniboxLink {
  readonly title: string;
  readonly url: string;
}

export interface OmniboxCommand {
  readonly id: string;
  readonly title: string;
  readonly keywords?: readonly string[];
}

export interface OmniboxSources {
  readonly history: readonly OmniboxLink[];
  readonly bookmarks: readonly OmniboxLink[];
  readonly commands: readonly OmniboxCommand[];
  /** Rótulo do buscador padrão, para a linha "Buscar no X". */
  readonly searchEngineLabel: string;
}

export interface OmniboxSuggestion {
  readonly kind: OmniboxSuggestionKind;
  readonly title: string;
  readonly subtitle?: string;
  /** Para navegar: a URL ou o texto cru. Ausente em comandos. */
  readonly value?: string;
  /** Para comandos: o id do comando a executar. */
  readonly commandId?: string;
}

export interface OmniboxOptions {
  readonly maxHistory?: number;
  readonly maxBookmarks?: number;
  readonly maxCommands?: number;
  readonly max?: number;
}

const DEFAULTS = { maxHistory: 4, maxBookmarks: 3, maxCommands: 3, max: 8 } as const;

function normalize(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("pt-BR");
}

/**
 * Parece um endereço, não uma busca? Regra deliberadamente conservadora: um
 * esquema web explícito, `localhost`, um host com ponto e sem espaço, ou uma
 * URL interna `moon://`. Na dúvida é busca — digitar "receita de pão" não pode
 * virar navegação para um domínio.
 */
export function looksLikeUrl(value: string): boolean {
  const v = value.trim();
  if (!v || /\s/.test(v.replace(/^\S+:\/\/\S*$/, ""))) {
    // Tem espaço fora de uma URL completa: é busca.
    if (/\s/.test(v) && !/^\S+:\/\/\S+$/.test(v)) return false;
  }
  if (/^https?:\/\/\S+$/i.test(v)) return true;
  if (/^moon:\/\//i.test(v)) return true;
  if (/^localhost(:\d+)?(\/\S*)?$/i.test(v)) return true;
  if (/\s/.test(v)) return false;
  // host.tld, sem espaço, com ao menos um ponto e um rótulo de topo plausível.
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?(\/\S*)?$/i.test(v);
}

function rank(haystackTitle: string, haystackUrl: string, terms: readonly string[]): number {
  const title = normalize(haystackTitle);
  const url = normalize(haystackUrl);
  let score = 0;
  for (const term of terms) {
    if (title.startsWith(term) || url.startsWith(term)) score += 10;
    else if (title.includes(` ${term}`) || url.includes(`/${term}`) || url.includes(`.${term}`)) score += 6;
    else if (title.includes(term) || url.includes(term)) score += 3;
    else return -1; // todo termo tem de aparecer em algum lugar
  }
  return score;
}

function matchCommand(command: OmniboxCommand, terms: readonly string[]): number {
  const title = normalize(command.title);
  const keywords = (command.keywords ?? []).map(normalize).join(" ");
  let score = 0;
  for (const term of terms) {
    if (title.startsWith(term)) score += 8;
    else if (title.includes(term)) score += 5;
    else if (keywords.includes(term)) score += 3;
    else return -1;
  }
  return score;
}

/** Normaliza uma URL para deduplicar (sem fragmento, sem barra final). */
function dedupeKey(url: string): string {
  try {
    const u = new URL(url);
    u.hash = "";
    const s = u.toString();
    return s.endsWith("/") ? s.slice(0, -1) : s;
  } catch {
    return url;
  }
}

export function buildOmniboxSuggestions(
  query: string,
  sources: OmniboxSources,
  options: OmniboxOptions = {}
): readonly OmniboxSuggestion[] {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const opts = { ...DEFAULTS, ...options };
  const terms = normalize(trimmed).split(/\s+/).filter(Boolean);
  const out: OmniboxSuggestion[] = [];
  const seen = new Set<string>();

  // 1. A primeira linha é sempre a ação direta do que foi digitado: navegar se
  //    parece endereço, senão buscar. É o que o Enter faria, tornado visível.
  if (looksLikeUrl(trimmed)) {
    out.push({ kind: "navigate", title: trimmed, subtitle: "Abrir endereço", value: trimmed });
  } else {
    out.push({ kind: "search", title: trimmed, subtitle: `Buscar no ${sources.searchEngineLabel}`, value: trimmed });
  }

  // 2. Favoritos primeiro (intenção explícita do usuário), depois histórico.
  //    Dedup por URL: um favorito ganha do histórico do mesmo endereço.
  const ranked = (links: readonly OmniboxLink[], kind: "bookmark" | "history", limit: number) =>
    links
      .map(link => ({ link, score: rank(link.title, link.url, terms) }))
      .filter(entry => entry.score >= 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(entry => ({ kind, title: entry.link.title || entry.link.url, subtitle: entry.link.url, value: entry.link.url }));

  for (const suggestion of ranked(sources.bookmarks, "bookmark", opts.maxBookmarks)) {
    const key = dedupeKey(suggestion.value!);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(suggestion);
  }
  for (const suggestion of ranked(sources.history, "history", opts.maxHistory)) {
    const key = dedupeKey(suggestion.value!);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(suggestion);
  }

  // 3. Comandos: ações do navegador (configurações, downloads, histórico…).
  const commands = sources.commands
    .map(command => ({ command, score: matchCommand(command, terms) }))
    .filter(entry => entry.score >= 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, opts.maxCommands)
    .map(entry => ({ kind: "command" as const, title: entry.command.title, subtitle: "Comando", commandId: entry.command.id }));
  out.push(...commands);

  return out.slice(0, opts.max);
}
