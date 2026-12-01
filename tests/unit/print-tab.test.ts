import { expect, it, vi } from "vitest";
import { fakeContents, fakeWindow, fakeWindows } from "../fixtures/browser-manager-harness.js";

const fixture = vi.hoisted(() => ({ contents: undefined as unknown }));

vi.mock("electron", async () => {
  const { electronMock: build } = await import("../fixtures/browser-manager-harness.js");
  return build(() => fixture.contents);
});

import { ElectronBrowserManager } from "../../apps/desktop/electron/browser/browser-manager.js";
import type { WindowManager } from "../../apps/desktop/electron/main/window-manager.js";

/**
 * Imprimir a página (B5).
 *
 * Não há E2E para isto de propósito: `contents.print()` abre o diálogo nativo
 * do sistema, que ficaria parado esperando uma pessoa e travaria a suíte. O que
 * dá para verificar sem diálogo é o caminho — quem imprime, com que opções, e
 * o que acontece quando não há o que imprimir.
 */
async function harness() {
  const contents = fakeContents();
  fixture.contents = contents;
  const windows = fakeWindows(fakeWindow());
  const manager = new ElectronBrowserManager(windows as unknown as WindowManager);
  const tab = await manager.createTab("window");
  return { manager, contents, tab };
}

it("prints the page with its backgrounds, so the paper matches the screen", async () => {
  const { manager, contents, tab } = await harness();
  await manager.navigate(tab.id, "https://example.com/");
  contents.print = vi.fn((_options: unknown, callback?: (ok: boolean, reason?: string) => void) => callback?.(true));

  await expect(manager.printTab(tab.id)).resolves.toBe(true);

  expect(contents.print).toHaveBeenCalledWith({ printBackground: true }, expect.any(Function));
});

it("does not try to print the Home page", async () => {
  // A nova aba não tem documento para imprimir; mandar o diálogo nativo abrir
  // ali seria só atrapalhar.
  const { manager, contents, tab } = await harness();
  contents.print = vi.fn();

  await expect(manager.printTab(tab.id)).resolves.toBe(false);

  expect(contents.print).not.toHaveBeenCalled();
});

it("does not treat a cancelled dialog as an error", async () => {
  // Desistir de imprimir é uma decisão do usuário, não falha do Moon.
  const erro = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const { manager, contents, tab } = await harness();
  await manager.navigate(tab.id, "https://example.com/");
  contents.print = vi.fn((_options: unknown, callback?: (ok: boolean, reason?: string) => void) => callback?.(false, "cancelled"));

  await expect(manager.printTab(tab.id)).resolves.toBe(false);

  expect(erro).not.toHaveBeenCalled();
  erro.mockRestore();
});

it("reports a real printing failure", async () => {
  const erro = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const { manager, contents, tab } = await harness();
  await manager.navigate(tab.id, "https://example.com/");
  contents.print = vi.fn((_options: unknown, callback?: (ok: boolean, reason?: string) => void) => callback?.(false, "Nenhuma impressora encontrada"));

  await expect(manager.printTab(tab.id)).resolves.toBe(false);

  expect(erro).toHaveBeenCalled();
  erro.mockRestore();
});

it("answers false for a tab that does not exist", async () => {
  const { manager } = await harness();

  await expect(manager.printTab("aba-que-nao-existe")).resolves.toBe(false);
});

it("resolves false instead of hanging when the tab is destroyed mid-dialog", async () => {
  // Fechar a aba/janela com o dialogo aberto podia deixar a promessa presa no
  // renderer para sempre. `once("destroyed")` resolve false e libera.
  const { manager, contents, tab } = await harness();
  await manager.navigate(tab.id, "https://example.com/");
  contents.print = vi.fn(); // nunca chama o callback
  const pending = manager.printTab(tab.id);
  contents.emit("destroyed");
  await expect(pending).resolves.toBe(false);
});

it("does not open a second print dialog for a tab already printing", async () => {
  const { manager, contents, tab } = await harness();
  await manager.navigate(tab.id, "https://example.com/");
  let chamadas = 0;
  contents.print = vi.fn(() => { chamadas += 1; }); // deixa a 1a pendente
  const first = manager.printTab(tab.id);
  const second = await manager.printTab(tab.id); // reentrante
  expect(second).toBe(false);
  expect(chamadas).toBe(1);
  contents.emit("destroyed"); // encerra a primeira
  await first;
});
