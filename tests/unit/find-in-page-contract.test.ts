import { expect, it } from "vitest";
import {
  FIND_TEXT_MAX_LENGTH,
  findResultFor,
  parseFindInPageRequest,
  parseFindStopAction
} from "../../packages/ipc/find-in-page-contract.js";

it("accepts a minimal query and defaults to a fresh forward search", () => {
  expect(parseFindInPageRequest({ tabId: "tab", text: "moon" })).toEqual({
    tabId: "tab",
    text: "moon",
    forward: true,
    matchCase: false,
    findNext: false
  });
});

it("keeps the caller's direction, case sensitivity and continuation flags", () => {
  expect(parseFindInPageRequest({ tabId: "tab", text: "Moon", forward: false, matchCase: true, findNext: true })).toEqual({
    tabId: "tab",
    text: "Moon",
    forward: false,
    matchCase: true,
    findNext: true
  });
});

it("refuses a query the renderer should never be able to send", () => {
  // Entrada do processo de interface é hostil por definição: tudo é validado na fronteira.
  expect(() => parseFindInPageRequest(undefined)).toThrow(TypeError);
  expect(() => parseFindInPageRequest("moon")).toThrow(TypeError);
  expect(() => parseFindInPageRequest({ text: "moon" })).toThrow(TypeError);
  expect(() => parseFindInPageRequest({ tabId: 7, text: "moon" })).toThrow(TypeError);
  expect(() => parseFindInPageRequest({ tabId: "tab", text: "" })).toThrow(TypeError);
  expect(() => parseFindInPageRequest({ tabId: "tab", text: 42 })).toThrow(TypeError);
  expect(() => parseFindInPageRequest({ tabId: "tab", text: "a".repeat(FIND_TEXT_MAX_LENGTH + 1) })).toThrow(TypeError);
  expect(() => parseFindInPageRequest({ tabId: "tab", text: "moon", forward: "yes" })).toThrow(TypeError);
  expect(() => parseFindInPageRequest({ tabId: "tab", text: "moon", matchCase: 1 })).toThrow(TypeError);
});

it("accepts text at the limit and preserves inner whitespace", () => {
  const text = "a".repeat(FIND_TEXT_MAX_LENGTH);
  expect(parseFindInPageRequest({ tabId: "tab", text }).text).toBe(text);
  expect(parseFindInPageRequest({ tabId: "tab", text: "  moon  base  " }).text).toBe("moon  base");
});

it("parses the stop action and refuses anything else", () => {
  expect(parseFindStopAction({ tabId: "tab", action: "clearSelection" })).toEqual({ tabId: "tab", action: "clearSelection" });
  expect(parseFindStopAction({ tabId: "tab", action: "keepSelection" })).toEqual({ tabId: "tab", action: "keepSelection" });
  expect(parseFindStopAction({ tabId: "tab" })).toEqual({ tabId: "tab", action: "clearSelection" });
  expect(() => parseFindStopAction({ tabId: "tab", action: "activateSelection" })).toThrow(TypeError);
  expect(() => parseFindStopAction({ action: "clearSelection" })).toThrow(TypeError);
});

it("maps an Electron found-in-page result into the shell's shape", () => {
  expect(findResultFor("tab", { requestId: 3, activeMatchOrdinal: 2, matches: 9, finalUpdate: true })).toEqual({
    tabId: "tab",
    activeMatch: 2,
    matches: 9,
    final: true
  });
});

it("reports no match as a zeroed result so the counter never shows a stale hit", () => {
  expect(findResultFor("tab", { requestId: 4, activeMatchOrdinal: 0, matches: 0, finalUpdate: true })).toEqual({
    tabId: "tab",
    activeMatch: 0,
    matches: 0,
    final: true
  });
});

it("clamps a nonsensical ordinal instead of trusting the renderer's arithmetic", () => {
  expect(findResultFor("tab", { requestId: 5, activeMatchOrdinal: 12, matches: 3, finalUpdate: false })).toEqual({
    tabId: "tab",
    activeMatch: 3,
    matches: 3,
    final: false
  });
  expect(findResultFor("tab", { requestId: 6, activeMatchOrdinal: -2, matches: 3, finalUpdate: false }).activeMatch).toBe(0);
});
