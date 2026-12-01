import { expect, it } from "vitest";
import { shouldPauseAnimatedWallpaper, type WallpaperPlaybackInputs } from "../../packages/wallpaper/playback.js";

const playing = (over: Partial<WallpaperPlaybackInputs> = {}): WallpaperPlaybackInputs => ({
  type: "animated", animate: true, hostVisible: true, documentHidden: false, lowPower: false, reducedMotion: false, ...over
});

it("plays an animated wallpaper when everything is favourable", () => {
  expect(shouldPauseAnimatedWallpaper(playing())).toBe(false);
});

it("pauses when the user turned animation off", () => {
  expect(shouldPauseAnimatedWallpaper(playing({ animate: false }))).toBe(true);
});

it("pauses when the window is not visible or the document is hidden", () => {
  expect(shouldPauseAnimatedWallpaper(playing({ hostVisible: false }))).toBe(true);
  expect(shouldPauseAnimatedWallpaper(playing({ documentHidden: true }))).toBe(true);
});

it("pauses on low power and on reduced-motion", () => {
  expect(shouldPauseAnimatedWallpaper(playing({ lowPower: true }))).toBe(true);
  expect(shouldPauseAnimatedWallpaper(playing({ reducedMotion: true }))).toBe(true);
});

it("never pauses a non-animated wallpaper, even with reduced motion", () => {
  for (const type of ["video", "procedural", "https", "image", "color", "gradient"] as const) {
    expect(shouldPauseAnimatedWallpaper(playing({ type, reducedMotion: true, hostVisible: false })), type).toBe(false);
  }
});

it("any single adverse condition is enough to pause", () => {
  // Confirma o OR: cada condicao isolada pausa, nenhuma depende das outras.
  const condicoes: Array<Partial<WallpaperPlaybackInputs>> = [
    { animate: false }, { hostVisible: false }, { documentHidden: true }, { lowPower: true }, { reducedMotion: true }
  ];
  for (const c of condicoes) expect(shouldPauseAnimatedWallpaper(playing(c)), JSON.stringify(c)).toBe(true);
});
