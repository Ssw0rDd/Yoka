import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Chat } from "@/lib/diario/diario";
import { memoriaVazia } from "@/lib/tutor/types";

const abrirChat = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/chat", () => ({ abrirChat }));
vi.mock("@/lib/limite", () => ({ permitir: () => true }));

import { DELETE, GET, POST } from "./route";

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
    exam: {
      provaId: "p1",
      items: [{ id: "q1", kind: "multipla", stem: "2+2", choices: [{ key: "A", label: "3" }, { key: "B", label: "4" }], answer: "B", why: "Quatro." }],
    },
    provas: [{
      id: "p1",
      createdAt: "2026-10-20T12:00:00.000Z",
      items: [{ id: "q1", kind: "multipla", stem: "2+2", choices: [{ key: "A", label: "3" }, { key: "B", label: "4" }] }],
      respostas: null,
      resultados: null,
      score: null,
      praise: "",
      critique: "",
    }],
    cartoes: [],
    desenhos: {},
    provaLinks: [],
    ...parcial,
  };
}

describe("link da prova do dono", () => {
  beforeEach(() => {
    abrirChat.mockReset();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-22T12:00:00.000Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("sem sessão não cria link", async () => {
    abrirChat.mockResolvedValue({ ok: false, resposta: new Response(null, { status: 401 }) });
    const resposta = await POST(new Request("http://localhost/api/chats/c1/provas/p1/link", { method: "POST" }), {
      params: Promise.resolve({ id: "c1", provaId: "p1" }),
    });
    expect(resposta.status).toBe(401);
  });

  it("cria URL opaca e não devolve gabarito", async () => {
    const aula = chat();
    abrirChat.mockResolvedValue({
      ok: true,
      userId: "ana",
      chat: aula,
      diario: { confirmarEdicao: async () => true },
    });
    const resposta = await POST(new Request("http://localhost/api/chats/c1/provas/p1/link", { method: "POST" }), {
      params: Promise.resolve({ id: "c1", provaId: "p1" }),
    });
    expect(resposta.status).toBe(200);
    const corpo = await resposta.json() as { url: string; expiraEm: string };
    expect(corpo.url).toMatch(/^http:\/\/localhost\/p\/[A-Za-z0-9_-]+$/);
    expect(corpo.expiraEm).toBe("2026-10-29T12:00:00.000Z");
    expect(JSON.stringify(corpo)).not.toContain("Quatro");
    expect(JSON.stringify(corpo)).not.toContain('"answer"');
  });

  it("sem gabarito recusa o link", async () => {
    abrirChat.mockResolvedValue({
      ok: true,
      userId: "ana",
      chat: chat({ exam: null }),
      diario: { confirmarEdicao: async () => true },
    });
    const resposta = await POST(new Request("http://localhost/api/chats/c1/provas/p1/link", { method: "POST" }), {
      params: Promise.resolve({ id: "c1", provaId: "p1" }),
    });
    expect(resposta.status).toBe(400);
  });

  it("GET não devolve token nem gabarito", async () => {
    const aula = chat({
      provaLinks: [{
        provaId: "p1",
        hash: "abc",
        criadoEm: "2026-10-20T12:00:00.000Z",
        revogado: false,
        teto: 80,
        gabarito: [{ id: "q1", kind: "multipla", stem: "2+2", choices: [], answer: "B", why: "Quatro." }],
        tentativas: [{ id: "t1", quando: "2026-10-20T13:00:00.000Z", score: 1, itens: 1 }],
      }],
    });
    abrirChat.mockResolvedValue({ ok: true, userId: "ana", chat: aula, diario: {} });
    const resposta = await GET(new Request("http://localhost/api/chats/c1/provas/p1/link"), {
      params: Promise.resolve({ id: "c1", provaId: "p1" }),
    });
    const corpo = await resposta.json();
    expect(corpo).toMatchObject({ ativo: true, expiraEm: "2026-10-27T12:00:00.000Z", tentativas: [{ score: 1, itens: 1 }] });
    expect(JSON.stringify(corpo)).not.toContain("Quatro");
    expect(JSON.stringify(corpo)).not.toContain("abc");
  });

  it("revogar some o acesso", async () => {
    const aula = chat({
      provaLinks: [{
        provaId: "p1",
        hash: "abc",
        criadoEm: "2026-10-20T12:00:00.000Z",
        revogado: false,
        teto: 80,
        gabarito: [],
        tentativas: [],
      }],
    });
    abrirChat.mockResolvedValue({
      ok: true,
      userId: "ana",
      chat: aula,
      diario: { confirmarEdicao: async () => true },
    });
    const resposta = await DELETE(new Request("http://localhost/api/chats/c1/provas/p1/link", { method: "DELETE" }), {
      params: Promise.resolve({ id: "c1", provaId: "p1" }),
    });
    expect(resposta.status).toBe(204);
    expect(aula.provaLinks?.[0]?.revogado).toBe(true);
  });

  it("GET informa que o link antigo já venceu sem expor gabarito", async () => {
    const aula = chat({ provaLinks: [{
      provaId: "p1", hash: "abc", criadoEm: "2026-10-20T12:00:00.000Z",
      revogado: false, teto: 80, gabarito: [{ id: "q1", kind: "multipla", stem: "2+2", choices: [], answer: "B", why: "Quatro." }],
      tentativas: [{ id: "t1", quando: "2026-10-21T12:00:00.000Z", score: 1, itens: 1 }],
    }] });
    abrirChat.mockResolvedValue({ ok: true, userId: "ana", chat: aula, diario: {} });
    vi.setSystemTime(new Date("2026-10-27T12:00:00.000Z"));
    const resposta = await GET(new Request("http://localhost/api/chats/c1/provas/p1/link"), {
      params: Promise.resolve({ id: "c1", provaId: "p1" }),
    });
    const corpo = await resposta.json();
    expect(corpo).toMatchObject({
      ativo: false, expiraEm: "2026-10-27T12:00:00.000Z",
      tentativas: [{ id: "t1", score: 1, itens: 1 }],
    });
    expect(JSON.stringify(corpo)).not.toContain("Quatro");
  });

  it("renovar mantém as tentativas anteriores no status do dono", async () => {
    const aula = chat({ provaLinks: [{
      provaId: "p1", hash: "antigo", criadoEm: "2026-10-20T12:00:00.000Z",
      revogado: false, teto: 80, gabarito: [],
      tentativas: [{ id: "t1", quando: "2026-10-21T12:00:00.000Z", score: 1, itens: 1 }],
    }] });
    abrirChat.mockResolvedValue({ ok: true, userId: "ana", chat: aula, diario: { confirmarEdicao: async () => true } });
    const contexto = { params: Promise.resolve({ id: "c1", provaId: "p1" }) };
    const criado = await POST(new Request("http://localhost/api/chats/c1/provas/p1/link", { method: "POST" }), contexto);
    expect(criado.status).toBe(200);
    expect((await criado.json()).tentativas).toMatchObject([{ id: "t1", score: 1 }]);
    expect(aula.provaLinks).toHaveLength(1);
    expect(aula.provaLinks?.[0]?.tentativasHistoricas).toHaveLength(1);
    aula.provaLinks?.[0]?.tentativas.push({ id: "t2", quando: "2026-10-22T12:00:01.000Z", score: 0, itens: 1 });
    const corpo = await (await GET(new Request("http://localhost/api/chats/c1/provas/p1/link"), contexto)).json();
    expect(corpo).toMatchObject({
      ativo: true, expiraEm: "2026-10-29T12:00:00.000Z",
      tentativas: [{ id: "t1", score: 1, itens: 1 }, { id: "t2", score: 0, itens: 1 }],
    });
  });

  it("falha ao renovar restaura o link anterior e suas tentativas", async () => {
    const aula = chat({ provaLinks: [{
      provaId: "p1", hash: "antigo", criadoEm: "2026-10-20T12:00:00.000Z",
      revogado: false, teto: 80, gabarito: [],
      tentativas: [{ id: "t1", quando: "2026-10-21T12:00:00.000Z", score: 1, itens: 1 }],
    }] });
    abrirChat.mockResolvedValue({ ok: true, userId: "ana", chat: aula, diario: {
      confirmarEdicao: async (_userId: string, _chat: Chat, reverter: (atual: Chat) => void) => {
        reverter(aula);
        throw new Error("disco");
      },
    } });
    const resposta = await POST(new Request("http://localhost/api/chats/c1/provas/p1/link", { method: "POST" }), {
      params: Promise.resolve({ id: "c1", provaId: "p1" }),
    });
    expect(resposta.status).toBe(503);
    expect(aula.provaLinks).toHaveLength(1);
    expect(aula.provaLinks?.[0]).toMatchObject({ hash: "antigo", revogado: false, tentativas: [{ id: "t1" }] });
  });

  it("falha ao revogar restaura o link atual, não o histórico", async () => {
    const aula = chat({ provaLinks: [
      { provaId: "p1", hash: "antigo", criadoEm: "2026-10-20T12:00:00.000Z", revogado: true, teto: 80, gabarito: [], tentativas: [] },
      { provaId: "p1", hash: "novo", criadoEm: "2026-10-22T12:00:00.000Z", revogado: false, teto: 80, gabarito: [], tentativas: [] },
    ] });
    abrirChat.mockResolvedValue({ ok: true, userId: "ana", chat: aula, diario: {
      confirmarEdicao: async (_userId: string, _chat: Chat, reverter: (atual: Chat) => void) => {
        reverter(aula);
        throw new Error("disco");
      },
    } });
    const resposta = await DELETE(new Request("http://localhost/api/chats/c1/provas/p1/link", { method: "DELETE" }), {
      params: Promise.resolve({ id: "c1", provaId: "p1" }),
    });
    expect(resposta.status).toBe(503);
    expect(aula.provaLinks?.map((item) => item.revogado)).toEqual([true, false]);
  });
});
