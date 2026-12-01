/**
 * Resolve o esquema claro/escuro (6.3), separado da UI para poder ser testado.
 *
 * Quatro modos: fixo claro/escuro, pelo sistema (`prefers-color-scheme`), ou
 * agendado por horário. O horário tem a parte traiçoeira — a janela clara pode
 * atravessar a meia-noite (clarear às 20:00, escurecer às 06:00) — e é onde
 * mora o erro de borda que o teste cobre.
 */

export type ThemeMode = "system" | "light" | "dark" | "scheduled";
export type ResolvedScheme = "light" | "dark";

export interface SchemeInputs {
  readonly mode: ThemeMode;
  /** Resultado de `matchMedia("(prefers-color-scheme: light)")`. */
  readonly prefersLight: boolean;
  /** Minutos desde a meia-noite, 0–1439. */
  readonly nowMinutes: number;
  readonly lightAt: string;
  readonly darkAt: string;
}

/** "HH:MM" → minutos (0–1439). Entrada malformada vira 0, nunca NaN. */
export function parseTimeToMinutes(value: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return 0;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return 0;
  return hours * 60 + minutes;
}

export function resolveScheme(inputs: SchemeInputs): ResolvedScheme {
  if (inputs.mode === "light" || inputs.mode === "dark") return inputs.mode;
  if (inputs.mode === "system") return inputs.prefersLight ? "light" : "dark";

  const now = ((inputs.nowMinutes % 1440) + 1440) % 1440;
  const light = parseTimeToMinutes(inputs.lightAt);
  const dark = parseTimeToMinutes(inputs.darkAt);
  if (light === dark) return "dark"; // janela degenerada: sem período claro
  // Janela clara normal (clareia antes de escurecer) vs. atravessando a meia-noite.
  return light < dark
    ? (now >= light && now < dark ? "light" : "dark")
    : (now >= light || now < dark ? "light" : "dark");
}
