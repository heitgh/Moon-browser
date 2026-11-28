// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { FindBar, type FindBarActions } from "../../ui/browser-shell/components/find-bar.js";
import type { FindInPageResult } from "../../ui/browser-shell/contracts.js";
import { FIND_TEXT_MAX_LENGTH } from "../../packages/ipc/find-in-page-contract.js";

const result = (activeMatch: number, matches: number): FindInPageResult => ({ tabId: "aba", activeMatch, matches, final: true });

describe("FindBar", () => {
  let search: Mock<FindBarActions["search"]>;
  let close: Mock<FindBarActions["close"]>;
  let bar: FindBar;

  const input = (): HTMLInputElement => bar.element.querySelector("input")!;
  const count = (): HTMLElement => bar.element.querySelector("[aria-live='polite']")!;
  const control = (label: string): HTMLButtonElement => bar.element.querySelector(`button[aria-label='${label}']`)!;
  const type = (value: string): void => {
    input().value = value;
    input().dispatchEvent(new Event("input", { bubbles: true }));
  };
  const key = (target: HTMLElement, init: KeyboardEventInit): void => {
    target.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
  };

  beforeEach(() => {
    search = vi.fn<FindBarActions["search"]>();
    close = vi.fn<FindBarActions["close"]>();
    bar = new FindBar({ search, close });
    document.body.append(bar.element);
  });

  it("começa fechada e acessível", () => {
    expect(bar.isOpen).toBe(false);
    expect(bar.element.hidden).toBe(true);
    expect(bar.element.className).toBe("moon-find-bar");
    expect(bar.element.getAttribute("role")).toBe("search");
    expect(bar.element.getAttribute("aria-label")).toBeTruthy();
    expect(input().type).toBe("search");
    expect(input().placeholder).toBeTruthy();
    expect(input().getAttribute("aria-label")).toBeTruthy();
  });

  it("open() mostra e foca o campo", () => {
    bar.open();
    expect(bar.isOpen).toBe(true);
    expect(document.activeElement).toBe(input());
  });

  it("open() com a barra aberta não busca de novo e seleciona o texto", () => {
    bar.open();
    type("lua");
    search.mockClear();
    const select = vi.spyOn(input(), "select");
    bar.open();
    expect(search).not.toHaveBeenCalled();
    expect(select).toHaveBeenCalled();
    expect(document.activeElement).toBe(input());
  });

  it("digitar dispara search com findNext false", () => {
    bar.open();
    type("lua");
    expect(search).toHaveBeenCalledWith("lua", { forward: true, findNext: false });
  });

  it("Enter avança e Shift+Enter volta, com findNext true", () => {
    bar.open();
    type("lua");
    search.mockClear();
    key(input(), { key: "Enter" });
    key(input(), { key: "Enter", shiftKey: true });
    expect(search).toHaveBeenNthCalledWith(1, "lua", { forward: true, findNext: true });
    expect(search).toHaveBeenNthCalledWith(2, "lua", { forward: false, findNext: true });
  });

  it("os botões anterior e seguinte navegam", () => {
    bar.open();
    type("lua");
    bar.render(result(1, 3));
    search.mockClear();
    control("Ocorrência seguinte").click();
    control("Ocorrência anterior").click();
    expect(search).toHaveBeenNthCalledWith(1, "lua", { forward: true, findNext: true });
    expect(search).toHaveBeenNthCalledWith(2, "lua", { forward: false, findNext: true });
  });

  it("contador mostra 'n de N'", () => {
    bar.open();
    type("lua");
    bar.render(result(2, 7));
    expect(count().textContent).toBe("2 de 7");
    expect(control("Ocorrência anterior").disabled).toBe(false);
    expect(control("Ocorrência seguinte").disabled).toBe(false);
  });

  it("mostra 'Nenhum resultado' e desabilita os botões sem ocorrências", () => {
    bar.open();
    type("xyz");
    bar.render(result(0, 0));
    expect(count().textContent).toBe("Nenhum resultado");
    expect(control("Ocorrência anterior").disabled).toBe(true);
    expect(control("Ocorrência seguinte").disabled).toBe(true);
  });

  it("botões começam desabilitados", () => {
    expect(control("Ocorrência anterior").disabled).toBe(true);
    expect(control("Ocorrência seguinte").disabled).toBe(true);
  });

  it("render(null) limpa o contador", () => {
    bar.open();
    type("lua");
    bar.render(result(1, 4));
    bar.render(null);
    expect(count().textContent).toBe("");
    expect(control("Ocorrência seguinte").disabled).toBe(true);
  });

  it("campo vazio chama close e não chama search", () => {
    bar.open();
    type("lua");
    bar.render(result(1, 2));
    search.mockClear();
    type("");
    expect(search).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledTimes(1);
    expect(count().textContent).toBe("");
  });

  it("Escape no campo e em botões fecha", () => {
    bar.open();
    key(input(), { key: "Escape" });
    expect(bar.isOpen).toBe(false);
    expect(close).toHaveBeenCalledTimes(1);
    bar.open();
    key(control("Ocorrência seguinte"), { key: "Escape" });
    expect(bar.isOpen).toBe(false);
    expect(close).toHaveBeenCalledTimes(2);
  });

  it("o botão Fechar fecha", () => {
    bar.open();
    control("Fechar").click();
    expect(bar.isOpen).toBe(false);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("close() duas vezes chama actions.close() uma só vez", () => {
    bar.open();
    bar.close();
    bar.close();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("close() com a barra nunca aberta não chama actions.close()", () => {
    bar.close();
    expect(close).not.toHaveBeenCalled();
  });

  it("texto do usuário não vira HTML", () => {
    bar.open();
    type("<img src=x onerror=alert(1)>");
    bar.render(result(1, 2));
    expect(bar.element.querySelector("img")).toBeNull();
    expect(count().children.length).toBe(0);
    expect(count().textContent).toBe("1 de 2");
  });
});

it("shows the total while the page is still counting instead of a misleading 0 de N", () => {
  // O Chromium emite atualizações parciais com ordinal 0 antes de fixar a ocorrência ativa.
  const actions = { search: vi.fn(), close: vi.fn() };
  const bar = new FindBar(actions);
  bar.open();
  bar.element.querySelector<HTMLInputElement>("input")!.value = "moon";

  bar.render({ tabId: "tab", activeMatch: 0, matches: 9, final: false });
  expect(bar.element.textContent).toContain("9 resultados");
  expect(bar.element.textContent).not.toContain("0 de");

  bar.render({ tabId: "tab", activeMatch: 0, matches: 1, final: false });
  expect(bar.element.textContent).toContain("1 resultado");
  expect(bar.element.textContent).not.toContain("1 resultados");

  bar.render({ tabId: "tab", activeMatch: 3, matches: 9, final: true });
  expect(bar.element.textContent).toContain("3 de 9");
});

it("caps the field at the length the IPC contract accepts", () => {
  const bar = new FindBar({ search: vi.fn(), close: vi.fn() });
  expect(bar.element.querySelector<HTMLInputElement>("input")!.maxLength).toBe(FIND_TEXT_MAX_LENGTH);
});
