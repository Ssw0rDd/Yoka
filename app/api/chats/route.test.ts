import { beforeEach, describe, expect, it, vi } from "vitest";
import { Diario, type Chat } from "@/lib/diario/diario";
import { memoriaVazia } from "@/lib/tutor/types";

const { usuarioId, diarioAtual, freioBloqueio, permitir } = vi.hoisted(() => ({
  usuarioId: vi.fn<() => Promise<string | null>>(),
  diarioAtual: vi.fn<() => Promise<unknown>>(),
  freioBloqueio: vi.fn<() => Promise<Response | null>>(),
  permitir: vi.fn<() => boolean>(),
}));

vi.mock("@/lib/identidade/sessao", () => ({ usuarioId }));
vi.mock("@/lib/api/bloqueio", () => ({ freioBloqueio }));
vi.mock("@/lib/api/manutencao", () => ({ freioManutencao: async () => null }));
vi.mock("@/lib/limite", () => ({ permitir }));
vi.mock("@/lib/diario/arquivo", () => ({ diarioAtual }));

import { GET, POST } from "./route";

function chat(id: string, userId: string, updatedAt: string): Chat {
  return {
    id, userId, title: `Aula ${id}`, createdAt: updatedAt, updatedAt,
    memory: memoriaVazia(), mindMap: [], messages: [], provas: [], cartoes: [], desenhos: {}, exam: null,
  };
}

beforeEach(() => {
  usuarioId.mockReset().mockResolvedValue("u1");
  diarioAtual.mockReset().mockResolvedValue({ criarConfirmado: async () => { throw new Error("disco"); } });
  freioBloqueio.mockReset().mockResolvedValue(null);
  permitir.mockReset().mockReturnValue(true);
});

describe("listagem de chats", () => {
  it("exige sessão antes de consultar os chats", async () => {
    usuarioId.mockResolvedValue(null);

    const resposta = await GET();

    expect(resposta.status).toBe(401);
    expect(await resposta.json()).toEqual({ error: { code: "NAO_AUTENTICADO", message: "Entre para continuar." } });
  });

  it("devolve somente os resumos do usuário, dos mais recentes para os antigos", async () => {
    diarioAtual.mockResolvedValue(new Diario([
      chat("antigo", "u1", "2026-10-10T12:00:00.000Z"),
      chat("outro-usuario", "u2", "2026-10-12T12:00:00.000Z"),
      chat("recente", "u1", "2026-10-14T12:00:00.000Z"),
    ]));

    const resposta = await GET();

    expect(resposta.status).toBe(200);
    expect(await resposta.json()).toEqual({ chats: [
      { id: "recente", title: "Aula recente", updatedAt: "2026-10-14T12:00:00.000Z", lembrete: "", temMemoria: false },
      { id: "antigo", title: "Aula antigo", updatedAt: "2026-10-10T12:00:00.000Z", lembrete: "", temMemoria: false },
    ] });
  });

  it("respeita bloqueio da conta", async () => {
    freioBloqueio.mockResolvedValue(Response.json({ error: { code: "BLOQUEIO", message: "Conta pausada." } }, { status: 403 }));

    const resposta = await GET();

    expect(resposta.status).toBe(403);
    expect((await resposta.json()).error.code).toBe("BLOQUEIO");
  });

  it("limita consultas repetidas", async () => {
    permitir.mockReturnValue(false);

    const resposta = await GET();

    expect(resposta.status).toBe(429);
    expect((await resposta.json()).error.code).toBe("LIMITE");
  });
});

describe("criação de chat", () => {
  it("não confirma chat novo se o arquivo rejeita a gravação", async () => {
    const resposta = await POST();
    expect(resposta.status).toBe(503);
    expect((await resposta.json()).error.code).toBe("INTERNO");
  });
});
