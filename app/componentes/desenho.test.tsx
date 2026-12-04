import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BarraDesenho, CORES_PAPEL } from "./desenho";

describe("barra de desenho", () => {
  it("agrupa ferramentas e cores com um ponto de Tab para cada escolha", () => {
    const html = renderToStaticMarkup(
      <BarraDesenho
        ferramenta="caneta"
        setFerramenta={() => {}}
        cor="#111111"
        setCor={() => {}}
        cores={CORES_PAPEL}
      />,
    );
    expect(html).toContain('role="group" aria-label="Ferramentas de desenho"');
    expect(html).toContain('role="radiogroup" aria-label="Ferramenta"');
    expect(html).toContain('role="radiogroup" aria-label="Cor"');
    expect(html.match(/role="radio" aria-checked="true"[^>]*tabindex="0"/g)).toHaveLength(2);
    expect(html.match(/role="radio" aria-checked="false"[^>]*tabindex="-1"/g)).toHaveLength(6);
  });

  it("não inclui cores no caminho do teclado com a borracha", () => {
    const html = renderToStaticMarkup(
      <BarraDesenho
        ferramenta="borracha"
        setFerramenta={() => {}}
        cor="#111111"
        setCor={() => {}}
        cores={CORES_PAPEL}
      />,
    );
    expect(html).not.toContain('aria-label="Cor"');
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
  });
});
