import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { cifrar, decifrar } from "./cifra";

describe("cifra do caderno", () => {
  const chave = randomBytes(32);

  it("volta o texto e não deixa o conteúdo em claro", () => {
    const arquivo = cifrar("segredo do aluno", chave);
    expect(arquivo.subarray(0, 5).toString("utf8")).toBe("YOKA1");
    expect(arquivo.toString("utf8")).not.toContain("segredo");
    expect(decifrar(arquivo, chave)).toBe("segredo do aluno");
  });

  it("chave errada não abre", () => {
    const arquivo = cifrar("oi", chave);
    expect(() => decifrar(arquivo, randomBytes(32))).toThrow();
  });
});
