import { contrast } from "../../ui/customization/customization-schema.js";

/**
 * Garante que um tema gerado (por exemplo, a partir de um wallpaper) seja
 * legível (6.3). A paleta extraída de uma imagem pode ter texto que mal se
 * distingue do fundo; aqui o texto é empurrado em direção ao preto ou ao branco
 * até alcançar o contraste alvo, **mantendo-se o mais perto possível** da cor
 * pretendida. Se nem o preto nem o branco alcançam o alvo contra aquele fundo
 * (fundo cinza-médio), devolve o melhor possível e **avisa** — a regra do mega
 * prompt: "se falhar, ajusta; se não der, avisa".
 *
 * Alvos WCAG AA: 4,5:1 para texto normal, 3:1 para texto secundário (muted) e
 * para elementos de interface como o realce de seleção.
 */
export const AA_NORMAL = 4.5;
export const AA_LARGE = 3;

const BLACK = "#000000";
const WHITE = "#ffffff";

function clampHex(value: string): string {
  const v = value.trim();
  return /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : "#000000";
}

function channels(hex: string): [number, number, number] {
  const h = clampHex(hex);
  return [1, 3, 5].map(i => Number.parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function toHex(rgb: readonly number[]): string {
  return `#${rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
}

function mix(from: string, to: string, ratio: number): string {
  const a = channels(from); const b = channels(to);
  return toHex([0, 1, 2].map(i => a[i]! * (1 - ratio) + b[i]! * ratio));
}

export interface ReadableResult {
  readonly color: string;
  /** Precisou mexer na cor para alcançar o alvo? */
  readonly adjusted: boolean;
  /** Alcançou o alvo? Falso quando nem preto nem branco bastam. */
  readonly ok: boolean;
}

const meetsAll = (color: string, surfaces: readonly string[], target: number): boolean =>
  surfaces.every(bg => contrast(color, bg) >= target);

const worstRatio = (color: string, surfaces: readonly string[]): number =>
  Math.min(...surfaces.map(bg => contrast(color, bg)));

/**
 * Cor legível sobre **todas** as superfícies dadas, partindo de `preferred`.
 *
 * Contra uma única superfície, o preto ou o branco sempre alcança 4,5:1 (o pior
 * caso é ~4,58). O que pode não dar é satisfazer superfícies que se contradizem
 * — um fundo escuro e um cartão quase branco não cabem numa mesma cor de texto.
 * Aí a função avisa (`ok: false`) e devolve o extremo de melhor pior-caso.
 */
export function readableOnAll(surfaces: readonly string[], preferred: string, target = AA_NORMAL): ReadableResult {
  if (meetsAll(preferred, surfaces, target)) return { color: clampHex(preferred), adjusted: false, ok: true };
  // Preferir o extremo que já satisfaz todas; se os dois satisfazem, ir pelo
  // que estiver mais perto de `preferred` (empurrão mínimo).
  const candidates = [WHITE, BLACK].filter(extreme => meetsAll(extreme, surfaces, target));
  if (!candidates.length) {
    const best = worstRatio(WHITE, surfaces) >= worstRatio(BLACK, surfaces) ? WHITE : BLACK;
    return { color: best, adjusted: true, ok: false };
  }
  const extreme = candidates.length === 2
    ? (contrast(preferred, WHITE) <= contrast(preferred, BLACK) ? WHITE : BLACK)
    : candidates[0]!;
  for (let ratio = 0.05; ratio <= 1; ratio += 0.05) {
    const candidate = mix(preferred, extreme, ratio);
    if (meetsAll(candidate, surfaces, target)) return { color: candidate, adjusted: true, ok: true };
  }
  return { color: extreme, adjusted: true, ok: true };
}

/** Caso de uma superfície só (realce de seleção contra o fundo, etc.). */
export function readableOn(background: string, preferred: string, target = AA_NORMAL): ReadableResult {
  return readableOnAll([background], preferred, target);
}

export interface ReadablePaletteColors {
  readonly background: string;
  readonly surface: string;
  readonly elevated: string;
  readonly text: string;
  readonly textMuted: string;
  readonly accent: string;
  readonly border: string;
}

export interface ReadablePaletteReport {
  readonly ok: boolean;
  readonly adjusted: boolean;
  readonly warnings: readonly string[];
  /** Pior contraste do texto normal entre fundo, surface e elevated. */
  readonly textRatio: number;
}

/**
 * Ajusta o texto (normal e muted) da paleta para ser legível sobre as três
 * superfícies onde ele aparece (fundo, surface, elevated) — vale o pior caso,
 * senão o texto ficaria legível no fundo mas não num cartão. Também garante o
 * realce de seleção (accent) a 3:1 contra o fundo.
 */
export function ensureReadablePalette(colors: ReadablePaletteColors): { colors: ReadablePaletteColors; report: ReadablePaletteReport } {
  const surfaces = [colors.background, colors.surface, colors.elevated];
  const warnings: string[] = [];
  let adjusted = false;
  let ok = true;

  // O texto tem de valer contra TODAS as superfícies onde aparece, não só uma:
  // legível no fundo mas não num cartão seria defeito.
  const textResult = readableOnAll(surfaces, colors.text, AA_NORMAL);
  if (textResult.adjusted) adjusted = true;
  if (!textResult.ok) { ok = false; warnings.push("As superfícies do tema são claras e escuras demais ao mesmo tempo para um único texto legível a 4,5:1; usando o melhor contraste possível."); }

  const mutedResult = readableOnAll(surfaces, colors.textMuted, AA_LARGE);
  if (mutedResult.adjusted) adjusted = true;
  if (!mutedResult.ok) { ok = false; warnings.push("Não foi possível garantir 3:1 para o texto secundário em todas as superfícies."); }

  // O realce aparece como seleção e como ícone ativo sobre fundo, surface e
  // elevated — tem de se destacar de todas, não só do fundo extraído.
  const accentResult = readableOnAll(surfaces, colors.accent, AA_LARGE);
  if (accentResult.adjusted) { adjusted = true; warnings.push("O realce foi ajustado para se destacar das superfícies."); }
  if (!accentResult.ok) { ok = false; warnings.push("Não foi possível garantir 3:1 para o realce em todas as superfícies."); }

  const result: ReadablePaletteColors = {
    ...colors,
    text: textResult.color,
    textMuted: mutedResult.color,
    accent: accentResult.color
  };
  const textRatio = Math.min(...surfaces.map(bg => contrast(result.text, bg)));
  return { colors: result, report: { ok, adjusted, warnings, textRatio } };
}
