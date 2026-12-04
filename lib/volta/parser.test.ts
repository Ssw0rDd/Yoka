import { describe, expect, it } from "vitest";
import { textoDaVolta, voltaBrutoSchema } from "./parser";

describe("parser do explicar de volta", () => {
  it("junta o que acertou e o que faltou, sem aula nova", () => {
    const saida = textoDaVolta(voltaBrutoSchema.parse({
      acertou: "Você lembrou que gás nobre quase não reage.",
      faltou: "Faltou o número de elétrons da camada de valência.",
      aula: "Aqui vai uma aula inteira",
    }));
    expect(saida.vazio).toBe(false);
    expect(saida.texto).toContain("O que você acertou:");
    expect(saida.texto).toContain("gás nobre");
    expect(saida.texto).toContain("O que faltou:");
    expect(saida.texto).not.toContain("aula inteira");
  });

  it("chat que não cobriu o ponto pode ter só faltou", () => {
    const saida = textoDaVolta(voltaBrutoSchema.parse({
      acertou: "",
      faltou: "Este chat não cobriu o ponto.",
    }));
    expect(saida.acertou).toBe("");
    expect(saida.texto).toBe("O que faltou: Este chat não cobriu o ponto.");
  });

  it("os dois vazios não viram resposta", () => {
    expect(textoDaVolta(voltaBrutoSchema.parse({})).vazio).toBe(true);
  });
});
