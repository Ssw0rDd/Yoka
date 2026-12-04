import { describe, expect, it } from "vitest";
import { encaixarPlayground } from "./playground-document";

describe("documento do playground", () => {
  const pagina = encaixarPlayground("<p>Arraste.</p>");

  it("base em preto e branco, com um acento e sem degradê nem sombra", () => {
    expect(pagina).toContain("--fundo:#0a0a0a");
    expect(pagina).toContain("--texto:#fafafa");
    expect(pagina).toContain("--acento:#ec4899");
    expect(pagina).toContain("accent-color:var(--acento)");
    expect(pagina).not.toMatch(/gradient\(|box-shadow:(?!none)/i);
  });

  it("a trava vem depois do HTML do modelo e tira degradê e sombra", () => {
    const comCor = encaixarPlayground('<style>body{background:linear-gradient(red,blue)}</style><p>x</p>');
    const trava = comCor.indexOf("background-image:none!important");
    expect(trava).toBeGreaterThan(comCor.indexOf("linear-gradient"));
    expect(comCor).toContain("box-shadow:none!important");
  });

  it("CSP primeiro e medida de altura no fim", () => {
    expect(pagina.indexOf("Content-Security-Policy")).toBeLessThan(pagina.indexOf("<style>"));
    expect(pagina).toContain('yoka:"altura"');
    expect(pagina.indexOf('yoka:"altura"')).toBeGreaterThan(pagina.indexOf("<p>Arraste.</p>"));
  });
});
