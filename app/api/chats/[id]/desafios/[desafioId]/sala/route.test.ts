import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Chat } from "@/lib/diario/diario";
import { codigoLimpo } from "@/lib/desafio/sala";
import { memoriaVazia } from "@/lib/tutor/types";

const abrirChat = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/chat", () => ({ abrirChat }));
vi.mock("@/lib/limite", () => ({ permitir: () => true }));

import { PATCH, POST } from "./route";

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
    desafios: [{
      id: "d-1",
      createdAt: "2026-10-20T12:00:00.000Z",
      items: [{ id: "d1", kind: "multipla", stem: "2+2", choices: [{ key: "A", label: "3" }, { key: "B", label: "4" }] }],
      respostas: null,
      resultados: null,
      score: null,
    }],
    desafio: {
      provaId: "d-1",
      items: [{ id: "d1", kind: "multipla", stem: "2+2", choices: [{ key: "A", label: "3" }, { key: "B", label: "4" }], answer: "B", why: "Quatro." }],
    },
    cartoes: [],
    desenhos: {},
    provaLinks: [],
    desafioSalas: [],
    ...parcial,
  };
}

describe("sala do desafio", () => {
  beforeEach(() => abrirChat.mockReset());

  it("sem sessão não cria sala", async () => {
    abrirChat.mockResolvedValue({ ok: false, resposta: new Response(null, { status: 401 }) });
    const resposta = await POST(new Request("http://localhost/api/chats/c1/desafios/d-1/sala", { method: "POST" }), {
      params: Promise.resolve({ id: "c1", desafioId: "d-1" }),
    });
    expect(resposta.status).toBe(401);
  });

  it("devolve código curto e não o gabarito", async () => {
    const aula = chat();
    abrirChat.mockResolvedValue({
      ok: true,
      userId: "ana",
      chat: aula,
      diario: { confirmarEdicao: async () => true },
    });
    const resposta = await POST(new Request("http://localhost/api/chats/c1/desafios/d-1/sala", { method: "POST" }), {
      params: Promise.resolve({ id: "c1", desafioId: "d-1" }),
    });
    const corpo = await resposta.json() as { codigo: string; url: string };
    expect(resposta.status).toBe(200);
    expect(codigoLimpo(corpo.codigo)).toBe(corpo.codigo);
    expect(corpo.url).toContain(`/d/${corpo.codigo}`);
    expect(JSON.stringify(corpo)).not.toContain("Quatro");
    expect(JSON.stringify(corpo)).not.toContain('"answer"');
  });

  it("sala já aberta volta igual, sem gravar nem arriscar apagá-la", async () => {
    const aula = chat();
    const viva = {
      desafioId: "d-1", hash: "hash", codigo: "CDEFGH", criadoEm: aula.createdAt,
      gabarito: aula.desafio!.items, tentativas: [],
    };
    aula.desafioSalas = [viva];
    const confirmarEdicao = vi.fn(async () => { throw new Error("disco cheio"); });
    abrirChat.mockResolvedValue({ ok: true, userId: "ana", chat: aula, diario: { confirmarEdicao } });
    const resposta = await POST(new Request("http://localhost/api/chats/c1/desafios/d-1/sala", { method: "POST" }), {
      params: Promise.resolve({ id: "c1", desafioId: "d-1" }),
    });
    expect(resposta.status).toBe(200);
    expect((await resposta.json()).codigo).toBe("CDEFGH");
    expect(confirmarEdicao).not.toHaveBeenCalled();
    expect(aula.desafioSalas).toEqual([viva]);
  });

  it("se o disco falha, desfaz só a sala nova", async () => {
    const aula = chat();
    const gravado = chat();
    const outra = {
      desafioId: "d-1", hash: "outra", codigo: "JKLMNP", criadoEm: aula.createdAt,
      gabarito: aula.desafio!.items, tentativas: [],
    };
    const confirmarEdicao = vi.fn(async (_userId: string, novo: Chat, reverter: (atual: Chat) => void) => {
      gravado.desafioSalas = [outra, ...(novo.desafioSalas ?? [])];
      reverter(gravado);
      throw new Error("disco cheio");
    });
    abrirChat.mockResolvedValue({ ok: true, userId: "ana", chat: aula, diario: { confirmarEdicao } });
    const resposta = await POST(new Request("http://localhost/api/chats/c1/desafios/d-1/sala", { method: "POST" }), {
      params: Promise.resolve({ id: "c1", desafioId: "d-1" }),
    });
    expect(resposta.status).toBe(503);
    expect(gravado.desafioSalas).toEqual([outra]);
  });

  it("anfitrião inicia a primeira pergunta compartilhada", async () => {
    const aula = chat();
    aula.desafioSalas = [{
      desafioId: "d-1", hash: "hash", codigo: "CDEFGH", criadoEm: aula.createdAt,
      gabarito: aula.desafio!.items, tentativas: [],
    }];
    abrirChat.mockResolvedValue({ ok: true, userId: "ana", chat: aula, diario: { confirmarEdicao: async () => true } });
    const resposta = await PATCH(new Request("http://localhost/api/chats/c1/desafios/d-1/sala", {
      method: "PATCH", headers: { "content-type": "application/json" },
      body: JSON.stringify({ acao: "iniciar", revisao: 0 }),
    }), { params: Promise.resolve({ id: "c1", desafioId: "d-1" }) });
    expect(resposta.status).toBe(200);
    const corpo = await resposta.json();
    expect(corpo.estado.fase).toBe("pergunta");
    expect(corpo.estado.item.stem).toBe("2+2");
    expect(JSON.stringify(corpo)).not.toContain("Quatro");
  });

  it("controle exige revisão atual e só revela a resposta ao fechar a pergunta", async () => {
    const aula = chat();
    aula.desafioSalas = [{
      desafioId: "d-1", hash: "hash", codigo: "CDEFGH", criadoEm: aula.createdAt,
      gabarito: aula.desafio!.items, tentativas: [],
    }];
    abrirChat.mockResolvedValue({ ok: true, userId: "ana", chat: aula, diario: { confirmarEdicao: async () => true } });
    const contexto = { params: Promise.resolve({ id: "c1", desafioId: "d-1" }) };
    const acao = (nome: string, revisao: number) => PATCH(new Request("http://localhost/api/chats/c1/desafios/d-1/sala", {
      method: "PATCH", headers: { "content-type": "application/json" },
      body: JSON.stringify({ acao: nome, revisao }),
    }), contexto);
    expect((await acao("iniciar", 0)).status).toBe(200);
    const stale = await acao("revelar", 0);
    expect(stale.status).toBe(409);
    const revelado = await acao("revelar", 1);
    expect(revelado.status).toBe(200);
    const corpo = await revelado.json();
    expect(corpo.estado.fase).toBe("revisao");
    expect(corpo.estado.resultado).toMatchObject({ answer: "B", explanation: "Quatro." });
    const final = await acao("proxima", 2);
    expect((await final.json()).estado.fase).toBe("encerrada");
  });

  it("ao encerrar salva placar uma vez no histórico existente", async () => {
    const aula = chat();
    aula.desafioSalas = [{
      desafioId: "d-1", hash: "hash", codigo: "CDEFGH", criadoEm: aula.createdAt,
      gabarito: aula.desafio!.items,
      tentativas: [{ id: "legada", quando: aula.createdAt, score: 0, itens: 1 }],
      fase: "revisao", indice: 0, revisao: 2,
      participantes: [{ id: "p1", tokenHash: "segredo-hash", respostas: [{ indice: 0, key: "B" }] }],
    }];
    abrirChat.mockResolvedValue({ ok: true, userId: "ana", chat: aula, diario: { confirmarEdicao: async () => true } });
    const req = () => new Request("http://localhost/api/chats/c1/desafios/d-1/sala", {
      method: "PATCH", headers: { "content-type": "application/json" },
      body: JSON.stringify({ acao: "proxima", revisao: 2 }),
    });
    const contexto = { params: Promise.resolve({ id: "c1", desafioId: "d-1" }) };
    expect((await PATCH(req(), contexto)).status).toBe(200);
    expect(aula.desafioSalas[0].tentativas).toMatchObject([
      { id: "legada", score: 0 }, { id: "p1", score: 1 },
    ]);
    expect((await PATCH(req(), contexto)).status).toBe(409);
    expect(aula.desafioSalas[0].tentativas).toHaveLength(2);
  });
});
