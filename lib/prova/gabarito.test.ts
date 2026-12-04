import { describe, expect, it } from "vitest";
import { memoriaVazia } from "@/lib/tutor/types";
import type { Chat } from "@/lib/diario/diario";
import { gabaritoParaCompartilhar } from "./gabarito";

function chat(parcial: Partial<Chat> = {}): Chat {
  return {
    id: "c1",
    userId: "ana",
    title: "Aula",
    createdAt: "2026-10-20T12:00:00.000Z",
    updatedAt: "2026-10-20T12:00:00.000Z",
    memory: memoriaVazia(),
    mindMap: [],
    messages: [],
    exam: null,
    provas: [],
    cartoes: [],
    desenhos: {},
    provaLinks: [],
    ...parcial,
  };
}

describe("gabarito para compartilhar", () => {
  it("usa o exam do servidor quando os ids batem", () => {
    const aula = chat({
      exam: { provaId: "p1", items: [{ id: "q1", kind: "multipla", stem: "2+2", choices: [], answer: "B", why: "Quatro." }] },
      provas: [{ id: "p1", createdAt: "2026-10-20T12:00:00.000Z", items: [{ id: "q1", kind: "multipla", stem: "2+2", choices: [] }], respostas: null, resultados: null, score: null, praise: "", critique: "" }],
    });
    expect(gabaritoParaCompartilhar(aula, "p1")?.[0]).toMatchObject({ id: "q1", answer: "B", why: "Quatro." });
  });

  it("sem exam nem correção, não inventa gabarito", () => {
    const aula = chat({
      provas: [{ id: "p1", createdAt: "2026-10-20T12:00:00.000Z", items: [{ id: "q1", kind: "multipla", stem: "2+2", choices: [] }], respostas: null, resultados: null, score: null, praise: "", critique: "" }],
    });
    expect(gabaritoParaCompartilhar(aula, "p1")).toBeNull();
  });

  it("questões com os mesmos ids não usam o gabarito de outra prova", () => {
    const aula = chat({
      exam: { provaId: "p2", items: [{ id: "q1", kind: "multipla", stem: "3+3", choices: [], answer: "C", why: "Seis." }] },
      provas: [{ id: "p1", createdAt: "2026-10-20T12:00:00.000Z", items: [{ id: "q1", kind: "multipla", stem: "2+2", choices: [] }], respostas: null, resultados: null, score: null, praise: "", critique: "" }],
    });
    expect(gabaritoParaCompartilhar(aula, "p1")).toBeNull();
  });

  it("preserva exam legado sem provaId quando só uma prova tem as mesmas questões", () => {
    const aula = chat({
      exam: { items: [{ id: "q1", kind: "multipla", stem: "2+2", choices: [], answer: "B", why: "Quatro." }] },
      provas: [{ id: "p1", createdAt: "2026-10-20T12:00:00.000Z", items: [{ id: "q1", kind: "multipla", stem: "2+2", choices: [] }], respostas: null, resultados: null, score: null, praise: "", critique: "" }],
    });
    expect(gabaritoParaCompartilhar(aula, "p1")?.[0]?.answer).toBe("B");
  });

  it("não associa exam legado a duas provas com conteúdo idêntico", () => {
    const prova = { id: "p1", createdAt: "2026-10-20T12:00:00.000Z", items: [{ id: "q1", kind: "multipla" as const, stem: "2+2", choices: [] }], respostas: null, resultados: null, score: null, praise: "", critique: "" };
    const aula = chat({
      exam: { items: [{ id: "q1", kind: "multipla", stem: "2+2", choices: [], answer: "B", why: "Quatro." }] },
      provas: [prova, { ...prova, id: "p2" }],
    });
    expect(gabaritoParaCompartilhar(aula, "p1")).toBeNull();
    expect(gabaritoParaCompartilhar(aula, "p2")).toBeNull();
  });

  it("usa a correção da própria prova quando o exam pertence a outra", () => {
    const aula = chat({
      exam: { provaId: "p2", items: [{ id: "q1", kind: "multipla", stem: "3+3", choices: [], answer: "C", why: "Seis." }] },
      provas: [{ id: "p1", createdAt: "2026-10-20T12:00:00.000Z", items: [{ id: "q1", kind: "multipla", stem: "2+2", choices: [] }], respostas: [], resultados: [{ id: "q1", status: "certa", answer: "B", explanation: "Quatro." }], score: 1, praise: "", critique: "" }],
    });
    expect(gabaritoParaCompartilhar(aula, "p1")?.[0]).toMatchObject({ stem: "2+2", answer: "B", why: "Quatro." });
  });
});
