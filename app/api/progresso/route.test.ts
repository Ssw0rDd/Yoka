import { beforeEach, describe, expect, it, vi } from "vitest";
import { Diario, type Chat } from "@/lib/diario/diario";
import type { ProvaPublica } from "@/lib/tutor/types";
import { memoriaVazia } from "@/lib/tutor/types";

const mocks = vi.hoisted(() => ({
  usuarioId: vi.fn(),
  diarioAtual: vi.fn(),
  freioBloqueio: vi.fn(),
  freioManutencao: vi.fn(),
  permitir: vi.fn(),
}));

vi.mock("@/lib/identidade/sessao", () => ({ usuarioId: mocks.usuarioId }));
vi.mock("@/lib/diario/arquivo", () => ({ diarioAtual: mocks.diarioAtual }));
vi.mock("@/lib/api/bloqueio", () => ({ freioBloqueio: mocks.freioBloqueio }));
vi.mock("@/lib/api/manutencao", () => ({ freioManutencao: mocks.freioManutencao }));
vi.mock("@/lib/limite", () => ({ permitir: mocks.permitir }));

import { GET } from "./route";

const agora = "2026-11-14T12:00:00.000Z";

function prova(id: string, corrigida: string | undefined, score: number, total = 2): ProvaPublica {
  return {
    id, createdAt: agora, correctedAt: corrigida,
    items: Array.from({ length: total }, (_, i) => ({ id: `${id}-${i}`, kind: "escrita", stem: "Pergunta", choices: [] })),
    respostas: [], resultados: [], score, praise: "", critique: "",
  };
}

function chat(id: string, userId: string): Chat {
  return {
    id, userId, title: "Aula", createdAt: agora, updatedAt: agora,
    memory: memoriaVazia(), mindMap: [], messages: [], cartoes: [], desenhos: {}, exam: null,
    provas: [
      prova("novembro-1", "2026-11-10T12:00:00.000Z", 1),
      prova("novembro-2", "2026-11-01T12:00:00.000Z", 2),
      prova("setembro", "2026-09-20T12:00:00.000Z", 1),
      prova("legada", undefined, 2),
    ],
  };
}

const pedido = (id = "c1") => new Request(`http://localhost/api/progresso?chatId=${id}`);

beforeEach(() => {
  mocks.usuarioId.mockReset().mockResolvedValue("u1");
  mocks.diarioAtual.mockReset().mockResolvedValue(Object.assign(
    new Diario([chat("c1", "u1"), chat("privado", "u2")]),
    { lerPerfil: () => null },
  ));
  mocks.freioBloqueio.mockReset().mockResolvedValue(null);
  mocks.freioManutencao.mockReset().mockResolvedValue(null);
  mocks.permitir.mockReset().mockReturnValue(true);
});

describe("progresso por chat", () => {
  it("agrupa provas por mês da correção em Brasília e exclui correções legadas sem data", async () => {
    const resposta = await GET(pedido());
    const { progresso } = await resposta.json();

    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("cache-control")).toBe("private, no-store");
    expect(progresso.registrado).toMatchObject({ provasCorrigidas: 4, mediaProvas: 0.75 });
    expect(progresso.periodos).toEqual([
      { mes: "2026-11", provas: 2, media: 0.75 },
      { mes: "2026-09", provas: 1, media: 0.5 },
    ]);
    expect(progresso.variacaoPontos).toBe(25);
    expect(progresso.correcoesSemData).toBe(1);
  });

  it("usa o mês de Brasília na virada UTC e mantém prova pendente sem nota", async () => {
    const exemplo = chat("c1", "u1");
    exemplo.provas = [
      prova("virada", "2026-11-01T01:30:00.000Z", 1),
      { ...prova("pendente", undefined, 0), resultados: null, respostas: null, score: null },
    ];
    mocks.diarioAtual.mockResolvedValue(Object.assign(new Diario([exemplo]), { lerPerfil: () => null }));

    const resposta = await GET(pedido());
    const { progresso } = await resposta.json();

    expect(progresso.periodos).toEqual([{ mes: "2026-10", provas: 1, media: 0.5 }]);
    expect(progresso.pendencias).toMatchObject({ provasSemCorrecao: 1, provaRecenteId: "pendente" });
    expect(progresso.provas[0]).toMatchObject({ id: "pendente", corrigida: false, corrigidaEm: null, acertos: null });
    expect(progresso.variacaoPontos).toBeNull();
  });

  it("não revela a existência de chat de outra pessoa", async () => {
    const resposta = await GET(pedido("privado"));
    expect(resposta.status).toBe(404);
    expect(await resposta.json()).toEqual({ error: { code: "NAO_ENCONTRADO", message: "Chat não encontrado." } });
  });

  it("exige sessão antes de ler o caderno", async () => {
    mocks.usuarioId.mockResolvedValue(null);
    const resposta = await GET(pedido());
    expect(resposta.status).toBe(401);
    expect(mocks.diarioAtual).not.toHaveBeenCalled();
  });

  it("respeita bloqueio e manutenção", async () => {
    mocks.freioBloqueio.mockResolvedValueOnce(new Response(null, { status: 403 }));
    expect((await GET(pedido())).status).toBe(403);
    mocks.freioManutencao.mockResolvedValueOnce(new Response(null, { status: 503 }));
    expect((await GET(pedido())).status).toBe(503);
  });
});
