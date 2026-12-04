import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashDoCodigo, type SalaDesafio } from "@/lib/desafio/sala";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import type { Chat } from "@/lib/diario/diario";
import { memoriaVazia } from "@/lib/tutor/types";

const diarioAtual = vi.hoisted(() => vi.fn());
const freioManutencaoPublica = vi.hoisted(() => vi.fn(async (): Promise<Response | null> => null));
vi.mock("@/lib/diario/arquivo", () => ({ diarioAtual }));
vi.mock("@/lib/limite", () => ({ permitir: () => true, estourou: () => false }));
vi.mock("@/lib/api/manutencao", () => ({ freioManutencaoPublica }));

import { GET, POST } from "./route";

const CODIGO = "CDEFGH";

function sala(): SalaDesafio {
  return {
    desafioId: "d-1",
    hash: hashDoCodigo(CODIGO),
    codigo: CODIGO,
    criadoEm: "2026-10-20T12:00:00.000Z",
    gabarito: [{ id: "d1", kind: "multipla", stem: "2+2", choices: [{ key: "A", label: "3" }, { key: "B", label: "4" }], answer: "B", why: "Quatro." }],
    tentativas: [],
  };
}

function aula(): Chat {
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
    desafios: [],
    cartoes: [],
    desenhos: {},
    provaLinks: [],
    desafioSalas: [sala()],
  };
}

describe("sala pública do desafio", () => {
  beforeEach(() => { diarioAtual.mockReset(); freioManutencaoPublica.mockReset().mockResolvedValue(null); });

  it("manutenção permite consultar sala, mas bloqueia participação", async () => {
    const chat = aula();
    const confirmarEdicao = vi.fn();
    diarioAtual.mockResolvedValue({ acharSalaDesafio: () => ({ chat, sala: chat.desafioSalas![0] }), confirmarEdicao });
    freioManutencaoPublica.mockResolvedValue(Response.json({ error: { code: "MANUTENCAO", message: "Em manutenção." } }, { status: 503 }));
    const contexto = { params: Promise.resolve({ codigo: CODIGO }) };
    const leitura = await GET(new Request(`http://localhost/api/desafios/salas/${CODIGO}`), contexto);
    const entrada = await POST(new Request(`http://localhost/api/desafios/salas/${CODIGO}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ acao: "entrar" }),
    }), contexto);
    expect(leitura.status).toBe(200);
    expect(entrada.status).toBe(503);
    expect((await entrada.json()).error.code).toBe("MANUTENCAO");
    expect(confirmarEdicao).not.toHaveBeenCalled();
  });

  it("não registra participante se a manutenção inicia antes da fila", async () => {
    const chat = aula();
    const confirmarEdicao = vi.fn();
    diarioAtual.mockResolvedValue({ acharSalaDesafio: () => ({ chat, sala: chat.desafioSalas![0] }), confirmarEdicao });
    freioManutencaoPublica.mockResolvedValueOnce(null).mockResolvedValueOnce(
      Response.json({ error: { code: "MANUTENCAO", message: "Em manutenção." } }, { status: 503 }),
    );
    const resposta = await POST(new Request(`http://localhost/api/desafios/salas/${CODIGO}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ acao: "entrar" }),
    }), { params: Promise.resolve({ codigo: CODIGO }) });
    expect(resposta.status).toBe(503);
    expect(confirmarEdicao).not.toHaveBeenCalled();
    expect(chat.desafioSalas![0]!.participantes ?? []).toHaveLength(0);
    expect(resposta.headers.get("set-cookie")).toBeNull();
  });

  it("código podre é 404", async () => {
    const resposta = await GET(new Request("http://localhost/api/desafios/salas/kahoot"), {
      params: Promise.resolve({ codigo: "kahoot" }),
    });
    expect(resposta.status).toBe(404);
    expect(diarioAtual).not.toHaveBeenCalled();
  });

  it("GET legado espera início e não adianta perguntas nem gabarito", async () => {
    const chat = aula();
    diarioAtual.mockResolvedValue({ acharSalaDesafio: () => ({ chat, sala: chat.desafioSalas![0] }) });
    const resposta = await GET(new Request("http://localhost/api/desafios/salas/" + CODIGO), {
      params: Promise.resolve({ codigo: CODIGO }),
    });
    const corpo = await resposta.json();
    expect(resposta.status).toBe(200);
    expect(corpo.fase).toBe("aguardando");
    expect(corpo.item).toBeNull();
    expect(JSON.stringify(corpo)).not.toContain("Quatro");
    expect(JSON.stringify(corpo)).not.toContain("2+2");
  });

  it("entrega antiga em lote pede atualização para não revelar gabarito cedo", async () => {
    const chat = aula();
    diarioAtual.mockResolvedValue({
      acharSalaDesafio: () => ({ chat, sala: chat.desafioSalas![0] }),
      confirmarEdicao: async () => true,
    });
    const resposta = await POST(new Request("http://localhost/api/desafios/salas/" + CODIGO, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ respostas: [{ id: "d1", key: "B" }] }),
    }), { params: Promise.resolve({ codigo: CODIGO }) });
    const corpo = await resposta.json();
    expect(resposta.status).toBe(409);
    expect(corpo.error.code).toBe("CONFLITO");
    expect(JSON.stringify(corpo)).not.toContain("Quatro");
  });

  it("duas pessoas veem a mesma pergunta, sem resposta até a revisão", async () => {
    const chat = aula();
    const sala = chat.desafioSalas![0];
    sala.fase = "pergunta";
    sala.indice = 0;
    sala.revisao = 1;
    sala.terminaEm = new Date(Date.now() + 20_000).toISOString();
    diarioAtual.mockResolvedValue({
      acharSalaDesafio: () => ({ chat, sala: chat.desafioSalas![0] }),
      confirmarEdicao: async () => true,
    });
    const endpoint = `http://localhost/api/desafios/salas/${CODIGO}`;
    const contexto = { params: Promise.resolve({ codigo: CODIGO }) };
    const entrar = () => POST(new Request(endpoint, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ acao: "entrar" }),
    }), contexto);
    const primeira = await entrar();
    const segunda = await entrar();
    expect(primeira.status).toBe(200);
    expect(segunda.status).toBe(200);
    const cookieA = primeira.headers.get("set-cookie")!.split(";")[0];
    const cookieB = segunda.headers.get("set-cookie")!.split(";")[0];
    expect(cookieA).not.toBe(cookieB);
    expect(primeira.headers.get("set-cookie")).toContain("HttpOnly");

    const ver = (cookie: string) => GET(new Request(endpoint, { headers: { cookie } }), contexto);
    const antesA = await (await ver(cookieA)).json();
    const antesB = await (await ver(cookieB)).json();
    expect(antesA.item.stem).toBe("2+2");
    expect(antesB.item.stem).toBe("2+2");
    expect(antesA.terminaEm).toBe(antesB.terminaEm);
    expect(antesA.resultado).toBeNull();
    expect(JSON.stringify(antesA)).not.toContain("Quatro");

    const responder = await POST(new Request(endpoint, {
      method: "POST", headers: { "content-type": "application/json", cookie: cookieA },
      body: JSON.stringify({ acao: "responder", indice: 0, revisao: 1, key: "B" }),
    }), contexto);
    expect(responder.status).toBe(200);
    const depoisA = await (await ver(cookieA)).json();
    const depoisB = await (await ver(cookieB)).json();
    expect(depoisA.respondeu).toBe(true);
    expect(depoisB.respondeu).toBe(false);
    expect(JSON.stringify(depoisA)).not.toContain('"answer"');
    expect(JSON.stringify(depoisA)).not.toContain("Quatro");
    expect(JSON.stringify(depoisB)).not.toContain("Quatro");

    sala.fase = "revisao";
    const revelado = await (await ver(cookieA)).json();
    expect(revelado.resultado).toMatchObject({ answer: "B", status: "certa", minhaResposta: "B" });
    expect(revelado.resultado.explanation).toBe("Quatro.");
  });

  it("prazo do servidor fecha a pergunta e recusa resposta tardia", async () => {
    const chat = aula();
    const sala = chat.desafioSalas![0];
    sala.fase = "pergunta";
    sala.indice = 0;
    sala.revisao = 1;
    sala.terminaEm = new Date(Date.now() - 1000).toISOString();
    diarioAtual.mockResolvedValue({
      acharSalaDesafio: () => ({ chat, sala: chat.desafioSalas![0] }),
      confirmarEdicao: async () => true,
    });
    const endpoint = `http://localhost/api/desafios/salas/${CODIGO}`;
    const contexto = { params: Promise.resolve({ codigo: CODIGO }) };
    const entrada = await POST(new Request(endpoint, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ acao: "entrar" }),
    }), contexto);
    const cookie = entrada.headers.get("set-cookie")!.split(";")[0];
    const estado = await (await GET(new Request(endpoint, { headers: { cookie } }), contexto)).json();
    expect(estado.fase).toBe("revisao");
    expect(estado.resultado).toMatchObject({ answer: "B", status: "branco" });
    const tardia = await POST(new Request(endpoint, {
      method: "POST", headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ acao: "responder", indice: 0, revisao: 1, key: "B" }),
    }), contexto);
    expect(tardia.status).toBe(409);
  });

  it("falha de gravação não deixa participante registrado", async () => {
    const chat = aula();
    diarioAtual.mockResolvedValue({
      acharSalaDesafio: () => ({ chat, sala: chat.desafioSalas![0] }),
      confirmarEdicao: async (_userId: string, gravado: Chat, reverter: (chat: Chat) => void) => {
        reverter(gravado);
        throw new Error("disco");
      },
    });
    const resposta = await POST(new Request(`http://localhost/api/desafios/salas/${CODIGO}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ acao: "entrar" }),
    }), { params: Promise.resolve({ codigo: CODIGO }) });
    expect(resposta.status).toBe(503);
    expect(resposta.headers.get("set-cookie")).toBeNull();
    expect(chat.desafioSalas![0].participantes ?? []).toHaveLength(0);
  });

  it("GET espera a gravação da sala e não expõe revisão que voltou atrás", async () => {
    const chat = aula();
    const sala = chat.desafioSalas![0];
    diarioAtual.mockResolvedValue({ acharSalaDesafio: () => ({ chat, sala }) });
    let liberar!: () => void;
    let iniciou!: () => void;
    const espera = new Promise<void>((resolve) => { liberar = resolve; });
    const inicio = new Promise<void>((resolve) => { iniciou = resolve; });
    const escrita = operacaoDoUsuario(chat.userId, async () => {
      sala.fase = "revisao";
      iniciou();
      await espera;
      sala.fase = "aguardando";
    });
    await inicio;
    let terminou = false;
    const leitura = GET(new Request(`http://localhost/api/desafios/salas/${CODIGO}`), {
      params: Promise.resolve({ codigo: CODIGO }),
    }).then((resposta) => { terminou = true; return resposta; });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(terminou).toBe(false);
    liberar();
    await escrita;
    const corpo = await (await leitura).json();
    expect(corpo.fase).toBe("aguardando");
    expect(corpo.resultado).toBeNull();
    expect(JSON.stringify(corpo)).not.toContain("Quatro");
  });
});
