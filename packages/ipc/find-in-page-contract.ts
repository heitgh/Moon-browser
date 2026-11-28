// Fronteira de entrada da busca na página: tudo que vem da interface é validado aqui.
export const FIND_TEXT_MAX_LENGTH = 200;
const TAB_ID_MAX_LENGTH = 80;

export type FindStopBehavior = "clearSelection" | "keepSelection";

export interface FindInPageRequest {
  readonly tabId: string;
  readonly text: string;
  /** Direção da próxima ocorrência. */
  readonly forward: boolean;
  readonly matchCase: boolean;
  /** `false` recomeça a busca; `true` avança a partir da ocorrência atual. */
  readonly findNext: boolean;
}

export interface FindStopRequest {
  readonly tabId: string;
  readonly action: FindStopBehavior;
}

export interface FindInPageResult {
  readonly tabId: string;
  /** 1-based; `0` quando não há ocorrência. */
  readonly activeMatch: number;
  readonly matches: number;
  /** `true` quando o Chromium terminou de contar. */
  readonly final: boolean;
}

/** Forma mínima do `found-in-page` do Electron de que dependemos. */
export interface FoundInPageLike {
  readonly requestId: number;
  readonly activeMatchOrdinal: number;
  readonly matches: number;
  readonly finalUpdate: boolean;
}

function record(value: unknown): Readonly<Record<string, unknown>> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new TypeError("Invalid find payload");
  return value as Readonly<Record<string, unknown>>;
}

function tabId(value: unknown): string {
  if (typeof value !== "string" || !value || value.length > TAB_ID_MAX_LENGTH) throw new TypeError("Invalid find tab");
  return value;
}

function flag(value: unknown, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  if (typeof value !== "boolean") throw new TypeError("Invalid find flag");
  return value;
}

export function parseFindInPageRequest(value: unknown): FindInPageRequest {
  const input = record(value);
  if (typeof input.text !== "string") throw new TypeError("Invalid find text");
  const text = input.text.trim();
  if (!text || text.length > FIND_TEXT_MAX_LENGTH) throw new TypeError("Invalid find text");
  return {
    tabId: tabId(input.tabId),
    text,
    forward: flag(input.forward, true),
    matchCase: flag(input.matchCase, false),
    findNext: flag(input.findNext, false)
  };
}

export function parseFindStopAction(value: unknown): FindStopRequest {
  const input = record(value);
  const action = input.action ?? "clearSelection";
  if (action !== "clearSelection" && action !== "keepSelection") throw new TypeError("Invalid find stop action");
  return { tabId: tabId(input.tabId), action };
}

export function findResultFor(tab: string, result: FoundInPageLike): FindInPageResult {
  // O Chromium conta de forma incremental e já reportou ordinal fora da faixa:
  // a interface mostra esse número, então ele é limitado aqui, não lá.
  const matches = Number.isSafeInteger(result.matches) && result.matches > 0 ? result.matches : 0;
  const ordinal = Number.isSafeInteger(result.activeMatchOrdinal) ? result.activeMatchOrdinal : 0;
  return {
    tabId: tab,
    activeMatch: Math.min(Math.max(ordinal, 0), matches),
    matches,
    final: result.finalUpdate === true
  };
}
