import { describe, expect, it } from "vitest";
import { corrigirDesafio, montarDesafioPublico } from "./jogar";
import type { GabaritoItem } from "@/lib/tutor/types";

const gabarito: GabaritoItem[] = [
  { id: "d1", kind: "multipla", stem: "2+2", choices: [{ key: "A", label: "3" }, { key: "B", label: "4" }, { key: "C", label: "5" }, { key: "D", label: "6" }], answer: "B", why: "Quatro." },
  { id: "d2", kind: "multipla", stem: "3+3", choices: [{ key: "A", label: "5" }, { key: "B", label: "6" }, { key: "C", label: "7" }, { key: "D", label: "8" }], answer: "B", why: "Seis." },
];

describe("jogo do desafio", () => {
  it("a folha pública não leva gabarito", () => {
    const publico = montarDesafioPublico("x", gabarito, "2026-10-20T12:00:00.000Z");
    expect(JSON.stringify(publico)).not.toContain("Quatro");
    expect(JSON.stringify(publico)).not.toContain('"answer"');
    expect(publico.items).toHaveLength(2);
  });

  it("soma só as certas", () => {
    expect(corrigirDesafio(gabarito, [{ id: "d1", key: "B" }, { id: "d2", key: "A" }]).score).toBe(1);
    expect(corrigirDesafio(gabarito, [{ id: "d1" }]).resultados[0]?.status).toBe("branco");
  });
});
