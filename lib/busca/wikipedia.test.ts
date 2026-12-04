import { describe, expect, it } from "vitest";
import { pesquisarWikipedia } from "./wikipedia";

describe("busca na Wikipédia", () => {
  it("devolve fonte e imagem com URL https, na ordem da busca", async () => {
    const falso = (async () =>
      new Response(
        JSON.stringify({
          query: {
            pages: {
              "2": {
                pageid: 2,
                title: "Clorofila",
                index: 2,
                extract: "Pigmento verde.",
                fullurl: "https://pt.wikipedia.org/wiki/Clorofila",
                thumbnail: { source: "http://inseguro.example/a.jpg" },
              },
              "1": {
                pageid: 1,
                title: "Fotossíntese",
                index: 1,
                extract: "Processo das plantas.",
                fullurl: "https://pt.wikipedia.org/wiki/Fotoss%C3%ADntese",
                thumbnail: { source: "https://upload.wikimedia.org/x.jpg" },
              },
            },
          },
        }),
        { status: 200 },
      )) as unknown as typeof fetch;

    const achados = await pesquisarWikipedia("fotossíntese", falso);
    expect(achados.sources.map((fonte) => fonte.title)).toEqual(["Fotossíntese", "Clorofila"]);
    expect(achados.sources[0]?.url).toBe("https://pt.wikipedia.org/wiki/Fotoss%C3%ADntese");
    expect(achados.images).toEqual([
      { id: "img-1", url: "https://upload.wikimedia.org/x.jpg", title: "Fotossíntese" },
    ]);
  });

  it("resposta ruim vira lista vazia", async () => {
    const falso = (async () => new Response("erro", { status: 500 })) as unknown as typeof fetch;
    expect(await pesquisarWikipedia("x", falso)).toEqual({ sources: [], images: [] });
  });
});
