import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import NaoEncontrada from "./not-found";

describe("página 404", () => {
  it("não ensina o painel e aponta o próximo passo", () => {
    const html = renderToStaticMarkup(<NaoEncontrada />);
    expect(html).toContain("Essa página não está no caderno");
    expect(html).toContain("Voltar ao estudo");
    expect(html).not.toContain("admin");
  });
});
