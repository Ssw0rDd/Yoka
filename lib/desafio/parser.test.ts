import { describe, expect, it } from "vitest";
import { desafioBrutoSchema, desafioPronto, itemPublico, itensDoDesafio } from "./parser";

const item = (id: string, certa = "B") => ({
  id,
  stem: `Pergunta ${id}`,
  choices: [
    { key: "A", label: "Uma" },
    { key: "B", label: "Duas" },
    { key: "C", label: "Três" },
    { key: "D", label: "Quatro" },
  ],
  answer: certa,
  why: "Porque duas.",
});

describe("parser do desafio", () => {
  it("só publica enunciado e alternativas", () => {
    const itens = itensDoDesafio(desafioBrutoSchema.parse({
      ready: true,
      falta: "",
      items: [item("d1"), item("d2"), item("d3"), item("d4"), item("d5")],
    }));
    expect(desafioPronto(itens)).toBe(true);
    expect(itemPublico(itens[0]!)).not.toHaveProperty("answer");
    expect(itemPublico(itens[0]!)).not.toHaveProperty("why");
    expect(JSON.stringify(itemPublico(itens[0]!))).not.toContain("Porque");
  });

  it("menos de cinco itens não abre o desafio", () => {
    const itens = itensDoDesafio(desafioBrutoSchema.parse({
      ready: true,
      falta: "",
      items: [item("d1"), item("d2")],
    }));
    expect(desafioPronto(itens)).toBe(false);
  });

  it("sem matéria devolve vazio", () => {
    expect(itensDoDesafio(desafioBrutoSchema.parse({ ready: false, falta: "Falta aula.", items: [] }))).toEqual([]);
  });
});
