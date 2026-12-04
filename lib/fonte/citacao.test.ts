import { describe, expect, it } from "vitest";
import { citacoesDaAula, dominio, urlDaImagem } from "./citacao";

describe("citação da aula", () => {
  it("amarra a foto da Wikipédia à página citada e ignora a outra", () => {
    const citacoes = citacoesDaAula(
      [{ id: "wiki-2", url: "https://pt.wikipedia.org/wiki/Gas", title: "Gás nobre", snippet: "Grupo 18." }],
      [
        { id: "img-1", url: "https://upload.wikimedia.org/a.jpg", title: "Tubo" },
        { id: "img-2", url: "https://upload.wikimedia.org/b.jpg", title: "Neônio" },
      ],
    );
    expect(citacoes[0]?.imagem?.id).toBe("img-2");
    expect(citacoes[0]?.fonte.snippet).toBe("Grupo 18.");
  });

  it("foto da web só entra se a fonte não for wiki de outra página", () => {
    const citacoes = citacoesDaAula(
      [{ id: "web-1", url: "https://exemplo.org/folha", title: "Folha", snippet: "Luz." }],
      [{ id: "web-img-1", url: "https://imgs.exemplo.org/folha.jpg", title: "Folha" }],
    );
    expect(citacoes[0]?.imagem?.id).toBe("web-img-1");
  });

  it("crédito usa o domínio, sem www", () => {
    expect(dominio("https://www.pt.wikipedia.org/wiki/Gas")).toBe("pt.wikipedia.org");
  });

  it("a foto passa pelo proxy", () => {
    expect(urlDaImagem("https://upload.wikimedia.org/a.jpg")).toBe(
      "/api/imagem?src=https%3A%2F%2Fupload.wikimedia.org%2Fa.jpg",
    );
  });
});
