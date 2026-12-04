import { describe, expect, it } from "vitest";
import { CENTRO_VIRTUAL, montarMapa } from "./layout";
import { adicionarNo, removerNo } from "./nos";
import type { NoMapa } from "@/lib/tutor/types";

const base: NoMapa[] = [
  { id: "raiz", title: "Química", parentId: null, mastery: "estudando" },
  { id: "gases", title: "Gases nobres", parentId: "raiz", mastery: "firme" },
  { id: "tabela", title: "Tabela periódica", parentId: "raiz", mastery: "novo" },
];

describe("mapa", () => {
  it("raiz no centro, ramos divididos entre os dois lados na mesma coluna", () => {
    const { nos, arestas } = montarMapa(base, "Química");
    const raiz = nos.find((no) => no.id === "raiz");
    expect(raiz).toMatchObject({ x: 0, y: 0, virtual: false, lado: 0 });
    const filhos = nos.filter((no) => no.id !== "raiz");
    expect(new Set(filhos.map((no) => Math.abs(no.x))).size).toBe(1);
    expect(filhos.map((no) => no.lado).sort()).toEqual([-1, 1]);
    expect(arestas).toHaveLength(2);
  });

  it("netos ficam numa coluna além do pai e não se sobrepõem", () => {
    const { nos } = montarMapa(
      [
        ...base,
        { id: "he", title: "Hélio", parentId: "gases", mastery: "firme" },
        { id: "ne", title: "Neônio", parentId: "gases", mastery: "firme" },
        { id: "ar", title: "Argônio", parentId: "gases", mastery: "estudando" },
      ],
      "Química",
    );
    const gases = nos.find((no) => no.id === "gases")!;
    const netos = nos.filter((no) => ["he", "ne", "ar"].includes(no.id));
    expect(new Set(netos.map((no) => no.x))).toEqual(new Set([gases.x * 2]));
    const ys = netos.map((no) => no.y).sort((a, b) => a - b);
    expect(ys[1]! - ys[0]!).toBeGreaterThanOrEqual(38);
    expect(ys[2]! - ys[1]!).toBeGreaterThanOrEqual(38);
    expect(gases.y).toBe(ys[1]);
  });

  it("várias raízes e pai inexistente ganham um centro com o título do chat", () => {
    const { nos, arestas } = montarMapa(
      [
        { id: "a", title: "A", parentId: null, mastery: "novo" },
        { id: "b", title: "B", parentId: "sumiu", mastery: "novo" },
      ],
      "Meu chat",
    );
    const centro = nos.find((no) => no.id === CENTRO_VIRTUAL);
    expect(centro).toMatchObject({ title: "Meu chat", virtual: true });
    expect(arestas.map((aresta) => aresta.para).sort()).toEqual(["a", "b"]);
  });

  it("um nó antigo com o id reservado não trava o desenho nem some do mapa", () => {
    const { nos, arestas } = montarMapa([
      { id: CENTRO_VIRTUAL, title: "Anotações", parentId: null, mastery: "novo" },
      { id: "b", title: "B", parentId: null, mastery: "novo" },
    ], "Meu chat");
    expect(nos).toHaveLength(3);
    expect(new Set(nos.map((no) => no.id)).size).toBe(3);
    expect(nos.find((no) => no.id === CENTRO_VIRTUAL)?.virtual).toBe(false);
    expect(nos.filter((no) => no.virtual)).toHaveLength(1);
    expect(arestas.map((aresta) => aresta.para).sort()).toEqual([CENTRO_VIRTUAL, "b"].sort());
  });

  it("ciclo de pais não trava o desenho", () => {
    const { nos } = montarMapa(
      [
        { id: "a", title: "A", parentId: "b", mastery: "novo" },
        { id: "b", title: "B", parentId: "a", mastery: "novo" },
      ],
      "x",
    );
    expect(nos.map((no) => no.id).sort()).toEqual(["a", "b"]);
  });

  it("aluno adiciona ramo, remove só o que criou, e os filhos sobem", () => {
    const com = adicionarNo(base, "  Hélio  ", "gases", "manual-1");
    expect(com?.at(-1)).toMatchObject({ id: "manual-1", title: "Hélio", manual: true, parentId: "gases" });
    expect(adicionarNo(base, "x", "nao-existe")).toBeNull();
    expect(adicionarNo(base, "   ", null)).toBeNull();

    const neto = [...(com ?? []), { id: "neto", title: "Voz fina", parentId: "manual-1", mastery: "novo" as const }];
    const sem = removerNo(neto, "manual-1");
    expect(Array.isArray(sem) && sem.find((no) => no.id === "neto")?.parentId).toBe("gases");
    expect(removerNo(base, "gases")).toBe("nao-manual");
    expect(removerNo(base, "fantasma")).toBe("nao-achado");
  });
});
