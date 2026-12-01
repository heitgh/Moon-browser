import { test, expect, _electron as electron } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";

/**
 * PDF abrindo no leitor embutido (B5).
 *
 * Isto é **teste de regressão, não correção**: investigando o B5 descobri que o
 * PDF já abre, e que não havia teste nenhum garantindo isso. Um `plugins: false`
 * no `webPreferences`, ou uma mudança no empacotador, derrubaria o leitor em
 * silêncio.
 *
 * Duas armadilhas que me custaram tempo e estão anotadas para quem vier:
 *
 * 1. **O documento externo é vazio por desenho.** O leitor do Chromium vive num
 *    frame de extensão aninhado, e `document.body` do documento de fora não tem
 *    nada. Olhar ali faz parecer que o PDF não renderizou. O observável certo é
 *    a **árvore de frames**, vista do processo principal.
 * 2. **PDF inválido também dá página branca.** O primeiro que fabriquei não
 *    tinha tabela `xref`, o PDFium recusou, e eu quase acusei o produto. A
 *    fixture em `tests/fixtures/moon-sample.pdf` é um PDF válido de verdade.
 */

const platformArguments = process.env.MOON_HEADLESS === "1" ? ["--ozone-platform=headless"] : [];
/** O leitor de PDF embutido do Chromium. */
const PDF_VIEWER = "chrome-extension://mhjfbmdgcfjbbpaeojofohoefgiehjai";

test("opens a PDF in the built-in viewer instead of leaving the tab blank", async () => {
  const pdf = readFileSync(join(process.cwd(), "tests/fixtures/moon-sample.pdf"));
  const server = createServer((_request, response) => {
    response.setHeader("content-type", "application/pdf");
    response.end(pdf);
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as { port: number };
  const url = `http://127.0.0.1:${port}/documento.pdf`;

  const userData = await mkdtemp(join(tmpdir(), "moon-e2e-pdf-"));
  const application = await electron.launch({
    args: [...platformArguments, `--user-data-dir=${userData}`, "."],
    cwd: process.cwd(),
    env: { ...process.env, NODE_ENV: "test", MOON_TEST_OFFLINE: "1", MOON_TEST_PROFILE_DIR: userData }
  });
  try {
    await expect.poll(() => application.windows().some(page => page.url().endsWith("/index.html"))).toBe(true);
    const window = application.windows().find(page => page.url().endsWith("/index.html"))!;
    await window.getByLabel("Pular configuração inicial").click();
    await window.getByPlaceholder("Pesquise ou digite um endereço").fill(url);
    await window.getByLabel("Abrir endereço").click();

    // A aba recebeu o endereço...
    await expect.poll(() => window.evaluate(() => (window as unknown as {
      moonBrowser: { getTabs(): Promise<Array<{ url: string }>> }
    }).moonBrowser.getTabs().then(tabs => tabs.map(tab => tab.url)))).toContain(url);

    // ...e o leitor embutido está montado dentro dela.
    await expect.poll(async () => application.evaluate(({ webContents }, alvo) => {
      const contents = webContents.getAllWebContents().find(item => item.getURL() === alvo);
      if (!contents) return [];
      return contents.mainFrame.framesInSubtree.map(frame => frame.url);
    }, url), { timeout: 20_000 }).toEqual(expect.arrayContaining([expect.stringContaining(PDF_VIEWER)]));
  } finally {
    await application.close().catch(() => undefined);
    server.close();
    await rm(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
