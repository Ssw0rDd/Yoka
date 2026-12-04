import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Chat } from "@/lib/diario/diario";
import { memoriaVazia } from "@/lib/tutor/types";

const abrirChat = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/chat", () => ({ abrirChat }));

import { PUT as salvarDesenho } from "./[id]/desenhos/[alvo]/route";
import { PATCH as responderCartao } from "./[id]/cartoes/[cartaoId]/route";
import { POST as criarRamo } from "./[id]/nos/route";
import { DELETE as apagarRamo } from "./[id]/nos/[noId]/route";
import { DELETE as esquecerMemoria } from "./[id]/memoria/route";

function chat(): Chat {
  return {
    id: "c1", userId: "ana", title: "Aula", createdAt: "2026-10-18T12:00:00.000Z", updatedAt: "2026-10-18T12:00:00.000Z",
    memory: memoriaVazia(), mindMap: [], messages: [], provas: [], cartoes: [], desenhos: {}, exam: null,
  };
}

describe("edições do chat", () => {
  beforeEach(() => { abrirChat.mockReset(); });

  it("desenho não responde 204 se o disco rejeita a gravação", async () => {
    abrirChat.mockResolvedValue({
      ok: true, userId: "ana", chat: chat(),
      diario: { gravar: () => true, confirmarEdicao: async () => { throw new Error("disco"); } },
    });
    const resposta = await salvarDesenho(new Request("http://localhost/api/chats/c1/desenhos/mapa", {
      method: "PUT", headers: { "content-type": "application/json" },
      body: JSON.stringify({ tracos: [{ cor: "#6633ee", largura: 2, modo: "caneta", pontos: [1, 2, 3, 4] }] }),
    }), { params: Promise.resolve({ id: "c1", alvo: "mapa" }) });
    expect(resposta.status).toBe(503);
  });

  it("revisão de cartão não confirma uma resposta sem gravação", async () => {
    abrirChat.mockResolvedValue({
      ok: true, userId: "ana",
      chat: { ...chat(), cartoes: [{ id: "k1", frente: "2+2", verso: "4", caixa: 1, proxima: "2026-10-18T12:00:00.000Z" }] },
      diario: { gravar: () => true, confirmarEdicao: async () => { throw new Error("disco"); } },
    });
    const resposta = await responderCartao(new Request("http://localhost/api/chats/c1/cartoes/k1", {
      method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ resultado: "acertei" }),
    }), { params: Promise.resolve({ id: "c1", cartaoId: "k1" }) });
    expect(resposta.status).toBe(503);
  });

  it("acerto devolve o cartão na caixa 2", async () => {
    const k1 = { id: "k1", frente: "2+2", verso: "4", caixa: 1, proxima: "2026-10-18T12:00:00.000Z" };
    abrirChat.mockResolvedValue({
      ok: true,
      userId: "ana",
      chat: { ...chat(), cartoes: [k1] },
      diario: { gravar: () => true, confirmarEdicao: async () => true },
    });
    const resposta = await responderCartao(
      new Request("http://localhost/api/chats/c1/cartoes/k1", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ resultado: "acertei" }),
      }),
      { params: Promise.resolve({ id: "c1", cartaoId: "k1" }) },
    );
    expect(resposta.status).toBe(200);
    const corpo = (await resposta.json()) as { chat: { cartoes: { id: string; caixa: number }[] } };
    expect(corpo.chat.cartoes.find((item) => item.id === "k1")?.caixa).toBe(2);
  });

  it("ramo novo não responde 201 se o disco rejeita a gravação", async () => {
    abrirChat.mockResolvedValue({
      ok: true, userId: "ana", chat: chat(),
      diario: { gravar: () => true, confirmarEdicao: async () => { throw new Error("disco"); } },
    });
    const resposta = await criarRamo(new Request("http://localhost/api/chats/c1/nos", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: "Ramo", parentId: null }),
    }), { params: Promise.resolve({ id: "c1" }) });
    expect(resposta.status).toBe(503);
  });

  it("remoção de ramo não responde sucesso se o disco rejeita a gravação", async () => {
    abrirChat.mockResolvedValue({
      ok: true, userId: "ana",
      chat: { ...chat(), mindMap: [{ id: "manual-1", title: "Ramo", parentId: null, mastery: "novo", manual: true }] },
      diario: { gravar: () => true, confirmarEdicao: async () => { throw new Error("disco"); } },
    });
    const resposta = await apagarRamo(new Request("http://localhost/api/chats/c1/nos/manual-1", {
      method: "DELETE",
    }), { params: Promise.resolve({ id: "c1", noId: "manual-1" }) });
    expect(resposta.status).toBe(503);
  });

  it("exclusão de memória retorna erro recuperável se o disco falha", async () => {
    const estado = chat();
    estado.memory.summary = "Frações";
    estado.mindMap = [{ id: "n1", title: "Frações", parentId: null, mastery: "novo", manual: true }];
    estado.cartoes = [{ id: "k1", frente: "2+2", verso: "4", caixa: 1, proxima: "2026-10-18T12:00:00.000Z" }];
    abrirChat.mockResolvedValue({
      ok: true, userId: "ana", chat: estado,
      diario: {
        esquecer: () => {
          estado.memory = memoriaVazia();
          estado.memoryRevision = 1;
          estado.mindMap = [];
          estado.cartoes = [];
          return estado;
        },
        gravado: async () => { throw new Error("disco"); },
        confirmarEdicao: async (_userId: string, _chat: Chat, reverter: (atual: Chat) => void) => {
          reverter(estado);
          throw new Error("disco");
        },
      },
    });
    const resposta = await esquecerMemoria(new Request("http://localhost/api/chats/c1/memoria", {
      method: "DELETE",
    }), { params: Promise.resolve({ id: "c1" }) });
    expect(resposta.status).toBe(503);
    expect(estado.memory.summary).toBe("Frações");
    expect(estado.memoryRevision).toBeUndefined();
    expect(estado.mindMap).toHaveLength(1);
    expect(estado.cartoes).toHaveLength(1);
  });
});
