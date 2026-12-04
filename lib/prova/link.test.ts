import { afterEach, describe, expect, it, vi } from "vitest";
import { memoriaVazia } from "@/lib/tutor/types";
import { Diario, type Chat } from "@/lib/diario/diario";
import { gravarLink, linkAtivo, prazoDoLink, registrarTentativa, revogarLink, TETO_TENTATIVAS } from "./link";

const gabarito = [{ id: "q1", kind: "multipla" as const, stem: "2+2", choices: [], answer: "B", why: "Quatro." }];

function chat(): Chat {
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
    provas: [{ id: "p1", createdAt: "2026-10-20T12:00:00.000Z", items: [], respostas: null, resultados: null, score: null, praise: "", critique: "" }],
    cartoes: [],
    desenhos: {},
    provaLinks: [],
  };
}

describe("link da prova", () => {
  afterEach(() => vi.useRealTimers());

  it("grava prazo de sete dias e fecha exatamente no vencimento", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-20T12:00:00.000Z"));
    const aula = chat();
    const link = gravarLink(aula, "p1", "h", gabarito);
    expect(prazoDoLink(link)).toBe("2026-10-27T12:00:00.000Z");
    vi.setSystemTime(new Date("2026-10-27T11:59:59.999Z"));
    expect(linkAtivo(aula, "p1")).toBe(link);
    vi.setSystemTime(new Date("2026-10-27T12:00:00.000Z"));
    expect(linkAtivo(aula, "p1")).toBeNull();
    expect(registrarTentativa(link, 1)).toBe("cheio");
  });

  it("link antigo sem prazo vence sete dias após criação; data inválida fecha", () => {
    vi.useFakeTimers();
    const aula = chat();
    const link = gravarLink(aula, "p1", "h", gabarito);
    delete link.expiraEm;
    link.criadoEm = "2026-10-20T12:00:00.000Z";
    expect(prazoDoLink(link)).toBe("2026-10-27T12:00:00.000Z");
    vi.setSystemTime(new Date("2026-10-27T11:59:59.999Z"));
    expect(linkAtivo(aula, "p1")).toBe(link);
    vi.setSystemTime(new Date("2026-10-27T12:00:00.000Z"));
    expect(linkAtivo(aula, "p1")).toBeNull();
    link.criadoEm = "inválido";
    expect(prazoDoLink(link)).toBeNull();
    expect(linkAtivo(aula, "p1")).toBeNull();
    link.criadoEm = "2026-10-20T12:00:00.000Z";
    link.expiraEm = "inválido";
    expect(linkAtivo(aula, "p1")).toBeNull();
    link.expiraEm = "2026-11-20T12:00:00.000Z";
    expect(prazoDoLink(link)).toBe("2026-10-27T12:00:00.000Z");
  });
  it("renova o hash, preserva tentativas anteriores e fecha o link antigo", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-20T12:00:00.000Z"));
    const aula = chat();
    const antigo = gravarLink(aula, "p1", "hash-antigo", gabarito);
    expect(registrarTentativa(antigo, 1)).not.toBe("cheio");
    vi.setSystemTime(new Date("2026-10-21T12:00:00.000Z"));
    gravarLink(aula, "p1", "hash-novo", gabarito);
    expect(aula.provaLinks).toHaveLength(1);
    expect(antigo.revogado).toBe(true);
    expect(aula.provaLinks?.[0]?.tentativasHistoricas).toHaveLength(1);
    expect(new Diario([aula]).acharLinkProva("hash-antigo")).toBeNull();
    expect(new Diario([aula]).acharLinkProva("hash-novo")?.link.hash).toBe("hash-novo");
    expect(registrarTentativa(antigo, 1)).toBe("cheio");
    expect(linkAtivo(aula, "p1")?.hash).toBe("hash-novo");
    expect(aula.provaLinks[0]?.gabarito[0]?.answer).toBe("B");
    expect(revogarLink(aula, "p1")).toBe(true);
    expect(aula.provaLinks[0]?.revogado).toBe(true);
    expect(aula.provaLinks[0]?.tentativasHistoricas).toHaveLength(1);
    expect(new Diario([aula]).acharLinkProva("hash-antigo")).toBeNull();
    expect(linkAtivo(aula, "p1")).toBeNull();
  });

  it("muitas renovações guardam um gabarito e acumulam resultados sem gastar o teto do link novo", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-20T12:00:00.000Z"));
    const aula = chat();
    for (let indice = 0; indice < 12; indice += 1) {
      const link = gravarLink(aula, "p1", `hash-${indice}`, gabarito);
      expect(registrarTentativa(link, 1)).not.toBe("cheio");
      vi.advanceTimersByTime(60_000);
    }
    const atual = gravarLink(aula, "p1", "hash-final", gabarito);
    expect(aula.provaLinks).toHaveLength(1);
    expect(atual.tentativasHistoricas).toHaveLength(12);
    expect(atual.tentativas).toHaveLength(0);
    expect(JSON.stringify(aula.provaLinks).match(/"answer"/g)).toHaveLength(1);
    expect(new Diario([aula]).acharLinkProva("hash-0")).toBeNull();
    expect(new Diario([aula]).acharLinkProva("hash-final")?.link).toBe(atual);
    expect(registrarTentativa(atual, 1)).not.toBe("cheio");
  });

  it("compacta registros duplicados antigos e preserva cada tentativa uma vez", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-22T12:00:00.000Z"));
    const aula = chat();
    aula.provaLinks = [
      {
        provaId: "p1", hash: "antigo-1", criadoEm: "2026-10-20T12:00:00.000Z", revogado: true,
        teto: 80, gabarito, tentativas: [{ id: "t1", quando: "2026-10-20T13:00:00.000Z", score: 1, itens: 1 }],
      },
      {
        provaId: "p1", hash: "antigo-2", criadoEm: "2026-10-21T12:00:00.000Z", revogado: false,
        teto: 80, gabarito,
        tentativasHistoricas: [{ id: "t1", quando: "2026-10-20T13:00:00.000Z", score: 1, itens: 1 }],
        tentativas: [{ id: "t2", quando: "2026-10-21T13:00:00.000Z", score: 0, itens: 1 }],
      },
    ];
    const novo = gravarLink(aula, "p1", "novo", gabarito);
    expect(aula.provaLinks).toEqual([novo]);
    expect(novo.tentativasHistoricas?.map((item) => item.id)).toEqual(["t1", "t2"]);
    expect(JSON.stringify(aula.provaLinks).match(/"answer"/g)).toHaveLength(1);
    expect(new Diario([aula]).acharLinkProva("antigo-2")).toBeNull();
  });

  it("tentativas históricas não consomem o teto de 80 do link renovado", () => {
    const aula = chat();
    const antigo = gravarLink(aula, "p1", "antigo", gabarito);
    antigo.tentativas = Array.from({ length: TETO_TENTATIVAS }, (_, indice) => ({
      id: `t${indice}`, quando: "2026-10-20T12:00:00.000Z", score: 1, itens: 1,
    }));
    const novo = gravarLink(aula, "p1", "novo", gabarito);
    expect(novo.tentativasHistoricas).toHaveLength(TETO_TENTATIVAS);
    expect(novo.tentativas).toHaveLength(0);
    expect(registrarTentativa(novo, 1)).not.toBe("cheio");
  });

  it("revogar some o acesso e recusa tentativa extra no teto", () => {
    const aula = chat();
    const link = gravarLink(aula, "p1", "h", gabarito);
    expect(revogarLink(aula, "p1")).toBe(true);
    expect(linkAtivo(aula, "p1")).toBeNull();
    expect(registrarTentativa(link, 1)).toBe("cheio");
    link.revogado = false;
    link.teto = TETO_TENTATIVAS;
    link.tentativas = Array.from({ length: TETO_TENTATIVAS }, () => ({
      id: "t",
      quando: "2026-10-20T12:00:00.000Z",
      score: 0,
      itens: 1,
    }));
    expect(registrarTentativa(link, 1)).toBe("cheio");
  });
});
