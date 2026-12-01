import { expect, it } from "vitest";
import { resolveScheme, parseTimeToMinutes, type SchemeInputs } from "../../packages/theme/scheme.js";

const at = (over: Partial<SchemeInputs>): SchemeInputs => ({
  mode: "scheduled", prefersLight: false, nowMinutes: 12 * 60, lightAt: "07:00", darkAt: "19:00", ...over
});
const hhmm = (h: number, m = 0) => h * 60 + m;

it("honours fixed light and dark modes", () => {
  expect(resolveScheme(at({ mode: "light", prefersLight: false }))).toBe("light");
  expect(resolveScheme(at({ mode: "dark", prefersLight: true }))).toBe("dark");
});

it("follows the system preference in system mode", () => {
  expect(resolveScheme(at({ mode: "system", prefersLight: true }))).toBe("light");
  expect(resolveScheme(at({ mode: "system", prefersLight: false }))).toBe("dark");
});

it("is light inside the daytime window and dark outside", () => {
  expect(resolveScheme(at({ nowMinutes: hhmm(12) }))).toBe("light");
  expect(resolveScheme(at({ nowMinutes: hhmm(6, 59) }))).toBe("dark");
  expect(resolveScheme(at({ nowMinutes: hhmm(20) }))).toBe("dark");
});

it("treats the light boundary as inclusive and the dark boundary as exclusive", () => {
  expect(resolveScheme(at({ nowMinutes: hhmm(7) }))).toBe("light");   // exatamente lightAt
  expect(resolveScheme(at({ nowMinutes: hhmm(19) }))).toBe("dark");   // exatamente darkAt
  expect(resolveScheme(at({ nowMinutes: hhmm(18, 59) }))).toBe("light");
});

it("handles a light window that crosses midnight", () => {
  // Clareia as 20:00, escurece as 06:00: claro a noite e de madrugada.
  const night = { lightAt: "20:00", darkAt: "06:00" };
  expect(resolveScheme(at({ ...night, nowMinutes: hhmm(23) }))).toBe("light");
  expect(resolveScheme(at({ ...night, nowMinutes: hhmm(3) }))).toBe("light");
  expect(resolveScheme(at({ ...night, nowMinutes: hhmm(12) }))).toBe("dark");
  expect(resolveScheme(at({ ...night, nowMinutes: hhmm(6) }))).toBe("dark"); // darkAt exclusivo→dark
  expect(resolveScheme(at({ ...night, nowMinutes: hhmm(20) }))).toBe("light");
});

it("falls back to dark for a degenerate window where light == dark", () => {
  expect(resolveScheme(at({ lightAt: "08:00", darkAt: "08:00", nowMinutes: hhmm(8) }))).toBe("dark");
});

it("parses times and rejects malformed input without NaN", () => {
  expect(parseTimeToMinutes("07:30")).toBe(450);
  expect(parseTimeToMinutes("00:00")).toBe(0);
  expect(parseTimeToMinutes("23:59")).toBe(1439);
  expect(parseTimeToMinutes("25:00")).toBe(0);
  expect(parseTimeToMinutes("lixo")).toBe(0);
  expect(parseTimeToMinutes("")).toBe(0);
});

it("normalizes an out-of-range nowMinutes instead of breaking", () => {
  expect(resolveScheme(at({ nowMinutes: hhmm(12) + 1440 }))).toBe("light"); // mesmo que meio-dia
  expect(resolveScheme(at({ nowMinutes: -60 }))).toBe("dark"); // 23:00
});
