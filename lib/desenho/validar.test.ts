import { describe, expect, it } from "vitest";
import { alvoValido, tracosSchema } from "./validar";
import { apagarPerto, caminhoTraco } from "./tracos";
import type { ProvaPublica } from "@/lib/tutor/types";

const traco = { cor: "#7c3aed", largura: 3, modo: "caneta" as const, pontos: [0, 0, 10, 10] };

const prova: ProvaPublica = {
  id: "p1",
  createdAt: "2026-10-17T00:00:00.000Z",
  items: [{ id: "q1", kind: "escrita", stem: "Quanto é 2 + 2?", choices: [] }],
  respostas: null,
  resultados: null,
  score: null,
  praise: "",
  critique: "",
};

describe("traços", () => {
  it("aceita traço bem formado e recusa cor livre, ponto ímpar e excesso", () => {
    expect(tracosSchema.safeParse([traco]).success).toBe(true);
    expect(tracosSchema.safeParse([{ ...traco, cor: "red" }]).success).toBe(false);
    expect(tracosSchema.safeParse([{ ...traco, pontos: [1, 2, 3] }]).success).toBe(false);
    expect(tracosSchema.safeParse(Array.from({ length: 401 }, () => traco)).success).toBe(false);
  });

  it("só aceita desenho no mapa ou numa questão que existe", () => {
    expect(alvoValido("mapa", [prova])).toBe(true);
    expect(alvoValido("prova.p1.q1", [prova])).toBe(true);
    expect(alvoValido("prova.p1.q9", [prova])).toBe(false);
    expect(alvoValido("prova.outra.q1", [prova])).toBe(false);
    expect(alvoValido("../../etc", [prova])).toBe(false);
  });

  it("borracha tira só o traço que passa perto", () => {
    const longe = { ...traco, pontos: [100, 100, 110, 110] };
    expect(apagarPerto([traco, longe], 5, 5, 6)).toEqual([longe]);
    expect(apagarPerto([longe], 0, 0, 6)).toBeNull();
  });

  it("caminho começa no primeiro ponto", () => {
    expect(caminhoTraco([1, 2, 3, 4, 5, 6])).toMatch(/^M 1 2/);
  });
});
