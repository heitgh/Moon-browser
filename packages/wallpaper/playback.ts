/**
 * Decisão de pausar um wallpaper animado (6.3), separada da UI para ter teste.
 *
 * O mega prompt exige que o wallpaper animado pause sozinho quando ninguém o
 * está vendo ou quando animar custa caro: janela sem foco, aba oculta, bateria
 * baixa / economia de energia, e `prefers-reduced-motion`. Também pausa se o
 * usuário desligou a animação. Só "animated" pode pausar — um fundo estático
 * não tem o que pausar.
 */
export interface WallpaperPlaybackInputs {
  /** Tipo do wallpaper; só `"animated"` pode pausar. String livre para não
   * acoplar à união exata do schema. */
  readonly type: string;
  /** O usuário deixou a animação ligada? */
  readonly animate: boolean;
  /** A shell (janela) está visível/focada? */
  readonly hostVisible: boolean;
  /** `document.hidden` — aba/janela oculta pelo sistema. */
  readonly documentHidden: boolean;
  /** Bateria baixa, economia de energia ou `save-data`. */
  readonly lowPower: boolean;
  /** `prefers-reduced-motion: reduce`. */
  readonly reducedMotion: boolean;
}

/**
 * Pausa quando animar não faz sentido ou custa caro. Qualquer motivo basta.
 * Um tipo não-animado nunca "pausa" (não há animação).
 */
export function shouldPauseAnimatedWallpaper(inputs: WallpaperPlaybackInputs): boolean {
  if (inputs.type !== "animated") return false;
  return (
    !inputs.animate ||
    !inputs.hostVisible ||
    inputs.documentHidden ||
    inputs.lowPower ||
    inputs.reducedMotion
  );
}
