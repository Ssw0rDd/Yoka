import { beforeEach, describe, expect, it, vi } from "vitest";
import { Diario, type Chat } from "@/lib/diario/diario";
import { turnosEmAndamento } from "@/lib/tutor/turnos-ativos";

const abrirChat = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/chat", () => ({ abrirChat }));
vi.mock("@/lib/limite", () => ({ permitir: () => true }));
import { PATCH } from "./route";
import { POST as compartilhar } from "../link/route";

function preparar() {
  const diario = new Diario([]);
  const chat = diario.criar("ana");
  const item = { id: "q1", kind: "escrita" as const, stem: "Explique fração.", choices: [] };
  chat.provas = [{ id: "p1", createdAt: new Date().toISOString(), items: [item], respostas: null, resultados: null, score: null, praise: "", critique: "" }];
  chat.exam = { provaId: "p1", items: [{ ...item, answer: "Parte do todo", why: "Razão entre partes." }] };
  const confirmarEdicao = vi.fn<(user: string, chat: Chat, reverter: (chat: Chat) => void) => Promise<boolean>>(async () => true);
  abrirChat.mockResolvedValue({ ok: true, userId: "ana", chat, diario: { confirmarEdicao } });
  return { chat, confirmarEdicao };
}
const contexto = { params: Promise.resolve({ id: "c1", provaId: "p1" }) };
function pedido(revisao = 0, itens = [{ id: "q1", enunciado: "Explique uma fração com exemplo.", ambigua: true }]) {
  return new Request("http://localhost/api/chats/c1/provas/p1/revisao", {
    method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ revisao, itens }),
  });
}

describe("revisão de prova antes da aplicação", () => {
  beforeEach(() => { abrirChat.mockReset(); turnosEmAndamento.clear(); });

  it("edita enunciado, preserva gabarito e impede compartilhar questão ambígua", async () => {
    const { chat } = preparar();
    const resposta = await PATCH(pedido(), contexto);
    expect(resposta.status).toBe(200);
    const corpo = await resposta.json();
    expect(corpo.chat.provas[0]).toMatchObject({ revisao: 1, ambiguas: ["q1"] });
    expect(chat.exam?.items[0]).toMatchObject({ stem: "Explique uma fração com exemplo.", answer: "Parte do todo" });
    expect(JSON.stringify(corpo)).not.toContain("Parte do todo");
    expect((await compartilhar(new Request("http://localhost/link", { method: "POST" }), contexto)).status).toBe(400);
    expect((await PATCH(pedido(1, [{ id: "q1", enunciado: "Explique uma fração com exemplo.", ambigua: false }]), contexto)).status).toBe(200);
    expect(chat.provas[0].ambiguas).toEqual([]);
  });

  it("recusa revisão desatualizada e questão desconhecida", async () => {
    preparar();
    expect((await PATCH(pedido(1), contexto)).status).toBe(409);
    expect((await PATCH(pedido(0, [{ id: "outra", enunciado: "Outra", ambigua: false }]), contexto)).status).toBe(400);
  });

  it("preserva prova aplicada mesmo após revogar o link", async () => {
    const { chat } = preparar();
    chat.provaLinks = [{ provaId: "p1", hash: "hash", criadoEm: new Date().toISOString(), revogado: true, teto: 80, gabarito: [], tentativas: [] }];
    expect((await PATCH(pedido(), contexto)).status).toBe(409);
    expect(chat.provas[0].items[0].stem).toBe("Explique fração.");
  });

  it("recusa edição durante turno ou depois da entrega", async () => {
    const { chat } = preparar();
    turnosEmAndamento.set("ana:c1", { signal: new AbortController().signal, terminou: Promise.resolve() });
    expect((await PATCH(pedido(), contexto)).status).toBe(409);
    turnosEmAndamento.clear();
    chat.provas[0].respostas = [];
    expect((await PATCH(pedido(), contexto)).status).toBe(409);
  });

  it("falha de disco reverte conteúdo, revisão e gabarito", async () => {
    const { chat, confirmarEdicao } = preparar();
    confirmarEdicao.mockImplementationOnce(async (_user, atual, reverter) => { reverter(atual); throw new Error("disco"); });
    expect((await PATCH(pedido(), contexto)).status).toBe(503);
    expect(chat.provas[0].revisao).toBeUndefined();
    expect(chat.exam?.items[0].stem).toBe("Explique fração.");
  });

  it("reserva o chat até terminar de gravar a revisão", async () => {
    const { confirmarEdicao } = preparar();
    let liberar!: () => void;
    let iniciou!: () => void;
    const inicio = new Promise<void>((resolver) => { iniciou = resolver; });
    confirmarEdicao.mockImplementationOnce(async () => {
      iniciou();
      await new Promise<void>((resolver) => { liberar = resolver; });
      return true;
    });
    const edicao = PATCH(pedido(), contexto);
    await inicio;
    expect(turnosEmAndamento.has("ana:c1")).toBe(true);
    liberar();
    expect((await edicao).status).toBe(200);
    expect(turnosEmAndamento.has("ana:c1")).toBe(false);
  });

  it("respeita recusa de posse e sessão antes de ler o corpo", async () => {
    abrirChat.mockResolvedValue({ ok: false, resposta: new Response(null, { status: 404 }) });
    expect((await PATCH(pedido(), contexto)).status).toBe(404);
  });
});
