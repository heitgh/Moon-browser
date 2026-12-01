import { expect, it } from "vitest";
import { readableOn, ensureReadablePalette, AA_NORMAL, type ReadablePaletteColors } from "../../packages/theme/readable-palette.js";
import { contrast } from "../../ui/customization/customization-schema.js";

/**
 * 6.3: tema a partir do wallpaper com contraste garantido. A régua é a mesma
 * função `contrast()` que o projeto já usa, então o teste mede o que o produto
 * mede — não uma conta paralela.
 */

it("keeps a colour that already passes", () => {
  const r = readableOn("#ffffff", "#111111", AA_NORMAL);
  expect(r.adjusted).toBe(false);
  expect(r.ok).toBe(true);
  expect(r.color).toBe("#111111");
});

it("pushes an unreadable text colour until it reaches 4.5:1", () => {
  // Texto cinza-claro sobre fundo branco: ilegivel. Tem de ser empurrado.
  const bg = "#ffffff";
  const r = readableOn(bg, "#cccccc", AA_NORMAL);
  expect(r.ok).toBe(true);
  expect(r.adjusted).toBe(true);
  expect(contrast(r.color, bg)).toBeGreaterThanOrEqual(AA_NORMAL);
});

it("goes toward white on a dark background", () => {
  const bg = "#101010";
  const r = readableOn(bg, "#303030", AA_NORMAL);
  expect(contrast(r.color, bg)).toBeGreaterThanOrEqual(AA_NORMAL);
});

it("always reaches 4.5:1 against a single surface (black or white always can)", () => {
  // Contra uma superficie so, o pior caso de max(preto,branco) e ~4.58, entao
  // sempre da. O "nao da" real e so com superficies que se contradizem.
  for (const bg of ["#808080", "#777777", "#2e2e2e", "#dddddd", "#5566ff"]) {
    const r = readableOn(bg, "#8a8a8a", AA_NORMAL);
    expect(r.ok, bg).toBe(true);
    expect(contrast(r.color, bg), bg).toBeGreaterThanOrEqual(AA_NORMAL);
  }
});

it("guarantees readable text over background, surface AND elevated (same direction)", () => {
  // Paleta realista: surface/elevated perto do fundo, como o extrator produz.
  const palette: ReadablePaletteColors = {
    background: "#15151f", surface: "#20202c", elevated: "#2a2a38",
    text: "#6a6a8a", textMuted: "#55556a", accent: "#4455dd", border: "#333355"
  };
  const { colors, report } = ensureReadablePalette(palette);
  for (const bg of [colors.background, colors.surface, colors.elevated]) {
    expect(contrast(colors.text, bg), `texto vs ${bg}`).toBeGreaterThanOrEqual(AA_NORMAL);
  }
  expect(report.textRatio).toBeGreaterThanOrEqual(AA_NORMAL);
  expect(report.adjusted).toBe(true);
  expect(report.ok).toBe(true);
});

it("leaves an already-readable palette untouched and reports ok", () => {
  const palette: ReadablePaletteColors = {
    background: "#12131a", surface: "#1b1c26", elevated: "#24252f",
    text: "#f5f7fc", textMuted: "#aab0c4", accent: "#8ab4ff", border: "#2c2e3a"
  };
  const { colors, report } = ensureReadablePalette(palette);
  expect(report.ok).toBe(true);
  expect(colors.text).toBe(palette.text);
});

it("warns when the surfaces contradict each other (dark bg + near-white card)", () => {
  // Nenhuma cor de texto e legivel a 4.5:1 ao mesmo tempo num fundo escuro e num
  // cartao quase branco. E o caso real de "se nao der, avisa".
  const palette: ReadablePaletteColors = {
    background: "#1a1a2e", surface: "#f0f0f6", elevated: "#f8f8fc",
    text: "#888888", textMuted: "#999999", accent: "#5566ff", border: "#444466"
  };
  const { report } = ensureReadablePalette(palette);
  expect(report.ok).toBe(false);
  expect(report.warnings.length).toBeGreaterThan(0);
});

it("nudges the accent to stand out from the background", () => {
  const palette: ReadablePaletteColors = {
    background: "#5566ff", surface: "#1b1c26", elevated: "#24252f",
    text: "#ffffff", textMuted: "#cccccc", accent: "#5566ff", border: "#2c2e3a"
  };
  const { colors } = ensureReadablePalette(palette);
  // Accent igual ao fundo nao se ve; tem de mudar.
  expect(colors.accent).not.toBe("#5566ff");
});
