import { describe, expect, it } from "vitest";
import { corrigirSemModelo, itensPublicos, statusDaResposta } from "./corrigir";

const multipla = {
  id: "q1",
  kind: "multipla" as const,
  stem: "2+2",
  choices: [{ key: "A", label: "3" }, { key: "B", label: "4" }],
  answer: "B",
  why: "Quatro.",
};

const escrita = {
  id: "q2",
  kind: "escrita" as const,
  stem: "Capital",
  choices: [],
  answer: "Paris",
  why: "França.",
};

describe("correção da prova compartilhada", () => {
  it("não leva gabarito para o cliente", () => {
    expect(itensPublicos([multipla])[0]).toEqual({
      id: "q1",
      kind: "multipla",
      stem: "2+2",
      choices: multipla.choices,
    });
    expect(itensPublicos([multipla])[0]).not.toHaveProperty("answer");
  });

  it("marca múltipla pela letra e escrita pelo texto normalizado", () => {
    expect(statusDaResposta(multipla, { id: "q1", key: "B" })).toBe("certa");
    expect(statusDaResposta(multipla, { id: "q1", key: "A" })).toBe("errada");
    expect(statusDaResposta(multipla, { id: "q1" })).toBe("branco");
    expect(statusDaResposta(escrita, { id: "q2", text: "paris" })).toBe("certa");
    expect(statusDaResposta(escrita, { id: "q2", text: "Lyon" })).toBe("errada");
  });

  it("soma 1 por certa", () => {
    const { score, resultados } = corrigirSemModelo(
      [multipla, escrita],
      [{ id: "q1", key: "B" }, { id: "q2", text: "Paris" }],
    );
    expect(score).toBe(2);
    expect(resultados.every((item) => item.status === "certa")).toBe(true);
  });
});
