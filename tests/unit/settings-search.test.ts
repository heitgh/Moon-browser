import { describe, expect, it } from "vitest";
import { searchSettings } from "../../ui/customization/settings-catalog.js";

describe("Moon Settings intent search", () => {
  it.each([["grossura da sidebar", "sidebar-width"], ["sumir workspace", "workspace-visibility"], ["imagem de fundo", "wallpaper"], ["ícone do site", "favicons"], ["abrir configurações em aba", "settings-page"]])("maps %s to %s", (query, id) => { expect(searchSettings(query)[0]?.id).toBe(id); });
  it("ignores accents and supports English synonyms", () => { expect(searchSettings("simbolo do site")[0]?.id).toBe("favicons"); expect(searchSettings("sidebar width")[0]?.id).toBe("sidebar-width"); });
});

it("finds the default browser setting by the words a person would type", () => {
  // O B4 só serve se a pessoa achar a opção. Em português e em inglês, e pela
  // intenção ("abrir links"), não só pelo nome exato da configuração.
  for (const consulta of ["navegador padrão", "navegador padrao", "default browser", "abrir links", "aplicativo padrão"]) {
    const achados = searchSettings(consulta);
    expect(achados.map(item => item.id), consulta).toContain("default-browser");
    expect(achados.find(item => item.id === "default-browser")?.section).toBe("system");
  }
});

it("finds settings by Portuguese intent synonyms, not just the exact name", () => {
  // O ponto do 6.2: quem nao sabe o nome da configuracao ainda a encontra.
  const acha = (q: string, id: string) => expect(searchSettings(q).map(s => s.id), q).toContain(id);
  acha("noturno", "theme-mode");        // nao estava nas keywords
  acha("anuncios", "privacy-controls"); // adblock/propaganda -> rastreadores
  acha("propaganda", "privacy-controls");
  acha("camera", "privacy-controls");   // permissoes
  acha("microfone", "privacy-controls");
  acha("buscador", "search-engine");
  acha("fundo", "wallpaper");
});

it("does not invent results for a synonym that leads nowhere", () => {
  // termo desconhecido nao casa nada
  expect(searchSettings("xyzinexistente")).toEqual([]);
});

it("keeps requiring every term, even with synonyms", () => {
  // "noturno gelatina": noturno->escuro casa theme-mode, mas gelatina nao casa
  // nada, entao o conjunto e vazio.
  expect(searchSettings("noturno gelatina")).toEqual([]);
});
