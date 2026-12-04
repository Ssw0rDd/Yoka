import { describe, expect, it } from "vitest";
import { consultaDaFala } from "./consulta";

describe("consulta de reserva", () => {
  it("fica só com as palavras do assunto", () => {
    expect(consultaDaFala("E o criptônio, onde aparece no dia a dia?")).toBe("criptônio");
    expect(consultaDaFala("Por que o hélio faz a voz ficar fina?")).toBe("hélio voz fina");
  });

  it("tira o prefixo da escolha de opção", () => {
    expect(consultaDaFala("Escolhi B: Revolução Francesa para o vestibular")).toBe("revolução francesa vestibular");
  });

  it("pedido sem assunto não vira busca", () => {
    expect(consultaDaFala("o que é isso?")).toBe("");
  });

  it("guarda no máximo quatro palavras, sem repetir", () => {
    expect(consultaDaFala("fotossíntese clorofila luz água gás carbônico fotossíntese")).toBe(
      "fotossíntese clorofila luz água",
    );
  });
});
