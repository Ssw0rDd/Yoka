import { describe, expect, it } from "vitest";
import { pedeFonte } from "./fonte-na-voz";

describe("busca na conversa por voz", () => {
  it("busca quando a fala pede um fato com fonte", () => {
    for (const fala of [
      "quem descobriu o argônio?",
      "quando caiu a Bastilha?",
      "onde fica a capital da Austrália?",
      "quanto custa uma passagem de metrô em São Paulo hoje em dia?",
      "qual foi a data da independência do Brasil?",
      "me fala uma notícia sobre a missão Artemis",
      "o que aconteceu em 1789",
      "me conta sobre Tiradentes",
    ]) {
      expect(pedeFonte(fala), fala).toBe(true);
    }
  });

  it("não busca em cumprimento, seguimento, opinião, conta ou conceito", () => {
    for (const fala of [
      "oi",
      "bom dia, tudo bem?",
      "obrigada!",
      "explica de novo",
      "não entendi, como assim?",
      "por que o céu é azul?",
      "o que você acha do meu jeito de estudar?",
      "quanto é 3 + 4 vezes 2?",
      "resolve a equação x ao quadrado menos 4 igual a zero",
      "o que é um gás nobre?",
      "me explica fotossíntese",
      "continua",
      "",
    ]) {
      expect(pedeFonte(fala), fala).toBe(false);
    }
  });
});
