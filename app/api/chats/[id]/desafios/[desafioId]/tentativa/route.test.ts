import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Chat } from "@/lib/diario/diario";
import { memoriaVazia } from "@/lib/tutor/types";

const abrirChat = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/chat", () => ({ abrirChat }));
vi.mock("@/lib/limite", () => ({ permitir: () => true }));

import { POST } from "./route";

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
    provas: [],
    desafios: [{
      id: "d-1",
      createdAt: "2026-10-20T12:00:00.000Z",
      items: [{ id: "d1", kind: "multipla", stem: "2+2", choices: [{ key: "A", label: "3" }, { key: "B", label: "4" }, { key: "C", label: "5" }, { key: "D", label: "6" }] }],
      respostas: null,
      resultados: null,
      score: null,
    }],
    desafio: {
      provaId: "d-1",
      items: [{ id: "d1", kind: "multipla", stem: "2+2", choices: [{ key: "A", label: "3" }, { key: "B", label: "4" }, { key: "C", label: "5" }, { key: "D", label: "6" }], answer: "B", why: "Quatro." }],
    },
    cartoes: [],
    desenhos: {},
    provaLinks: [],
  };
}

describe("entrega do desafio", () => {
  beforeEach(() => abrirChat.mockReset());

  it("sem sessão não corrige", async () => {
    abrirChat.mockResolvedValue({ ok: false, resposta: new Response(null, { status: 401 }) });
    const resposta = await POST(new Request("http://localhost/api/chats/c1/desafios/d-1/tentativa", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ respostas: [{ id: "d1", key: "B" }] }),
    }), { params: Promise.resolve({ id: "c1", desafioId: "d-1" }) });
    expect(resposta.status).toBe(401);
  });

  it("corrige no servidor e o cliente não recebe o gabarito cru do campo desafio", async () => {
    const aula = chat();
    abrirChat.mockResolvedValue({
      ok: true,
      userId: "ana",
      chat: aula,
      diario: { confirmarEdicao: async () => true },
    });
    const resposta = await POST(new Request("http://localhost/api/chats/c1/desafios/d-1/tentativa", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ respostas: [{ id: "d1", key: "B" }] }),
    }), { params: Promise.resolve({ id: "c1", desafioId: "d-1" }) });
    const corpo = await resposta.json() as { chat: { desafios: { score: number }[]; desafio?: unknown } };
    expect(resposta.status).toBe(200);
    expect(corpo.chat.desafios[0]?.score).toBe(1);
    expect(corpo.chat).not.toHaveProperty("desafio");
  });
});
