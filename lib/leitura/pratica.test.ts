import { describe, expect, it } from "vitest";
import { confereResposta } from "./pratica";

describe("confereResposta", () => {
  it("texto sem diferença de caixa, acento, espaço e artigo", () => {
    expect(confereResposta("  Mitocôndria ", "mitocondria")).toBe(true);
    expect(confereResposta("a MITOCONDRIA.", "mitocôndria")).toBe(true);
    expect(confereResposta("Revolução   Francesa", "revolucao francesa")).toBe(true);
    expect(confereResposta("núcleo", "mitocôndria")).toBe(false);
  });

  it("número com vírgula ou ponto, com tolerância", () => {
    expect(confereResposta("2,5", "2.5")).toBe(true);
    expect(confereResposta("2.50", "2,5")).toBe(true);
    expect(confereResposta("0,333333333", "1/3")).toBe(true);
    expect(confereResposta("0,33", "1/3")).toBe(false);
    expect(confereResposta("1000000.5", "1000000,5")).toBe(true);
    expect(confereResposta("0,0000000001", "0")).toBe(true);
    expect(confereResposta("0,001", "0")).toBe(false);
    expect(confereResposta("-3", "−3")).toBe(true);
    expect(confereResposta("3", "-3")).toBe(false);
  });

  it("fração, expressão e raiz contam pelo valor", () => {
    expect(confereResposta("1/2", "0,5")).toBe(true);
    expect(confereResposta("0,5", "1/2")).toBe(true);
    expect(confereResposta("49-40", "9")).toBe(true);
    expect(confereResposta("(-7)^2 - 4*1*10", "9")).toBe(true);
    expect(confereResposta("√81", "9")).toBe(true);
    expect(confereResposta("2pi", "6,283185307")).toBe(true);
  });

  it('"x = 2" vale "2", e o que vem depois do último "="', () => {
    expect(confereResposta("x = 2", "2")).toBe(true);
    expect(confereResposta("Δ = 49 - 40 = 9", "9")).toBe(true);
    expect(confereResposta("2", "x = 2")).toBe(true);
    expect(confereResposta("x = 3", "2")).toBe(false);
  });

  it("unidade: aceita sem unidade e com a mesma, recusa outra", () => {
    expect(confereResposta("3 m", "3")).toBe(true);
    expect(confereResposta("3m", "3 m")).toBe(true);
    expect(confereResposta("3 metros", "3 m")).toBe(true);
    expect(confereResposta("9,8 m/s²", "9.8")).toBe(true);
    expect(confereResposta("20 °C", "20")).toBe(true);
    expect(confereResposta("3 km", "3 m")).toBe(false);
  });

  it("alternativas separadas por |", () => {
    expect(confereResposta("meio", "0,5|meio|1/2")).toBe(true);
    expect(confereResposta("2/4", "0,5|meio")).toBe(true);
    expect(confereResposta("um terço", "0,5|meio")).toBe(false);
  });

  it("conjunto em qualquer ordem quando a esperada tem ;", () => {
    for (const dada of ["2 e 5", "5 e 2", "2, 5", "{2;5}", "{5; 2}", "x = 2 ou x = 5", "x1 = 5, x2 = 2", "S = {2, 5}", "2; 5"]) {
      expect(confereResposta(dada, "2; 5"), dada).toBe(true);
    }
    expect(confereResposta("2", "2; 5")).toBe(false);
    expect(confereResposta("2; 5; 7", "2; 5")).toBe(false);
    expect(confereResposta("2; 2", "2; 5")).toBe(false);
    expect(confereResposta("2,5", "2; 5")).toBe(false);
    expect(confereResposta("-1 e 3", "3; -1")).toBe(true);
    expect(confereResposta("1/2 e 2", "0,5; 2")).toBe(true);
  });

  it("vazio ou lixo nunca é certo", () => {
    expect(confereResposta("", "9")).toBe(false);
    expect(confereResposta("   ", "9")).toBe(false);
    expect(confereResposta("9", "")).toBe(false);
    expect(confereResposta("abc", "9")).toBe(false);
    expect(confereResposta("9".repeat(500), "9")).toBe(false);
    expect(confereResposta(undefined as unknown as string, "9")).toBe(false);
  });
});
