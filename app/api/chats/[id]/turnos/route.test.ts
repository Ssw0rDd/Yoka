import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MensagemChat } from "@/lib/diario/diario";
import { Cancelado } from "@/lib/tutor/cancelamento";
import { esquecerLimite } from "@/lib/limite";

const takeTurn = vi.hoisted(() => vi.fn());
const devolverPergunta = vi.hoisted(() => vi.fn());
const gravar = vi.hoisted(() => vi.fn(() => true));
const garantirGravado = vi.hoisted(() => vi.fn(async () => {}));
const registrarLog = vi.hoisted(() => vi.fn());
const chamarModelo = vi.hoisted(() => vi.fn(async () => "ok"));
const lerChat = vi.hoisted(() => vi.fn());
const planoAtual = vi.hoisted(() => ({ voz: false }));
const bloqueioDe = vi.hoisted(() => vi.fn((): { motivo: string; ate: string | null } | null => null));

vi.mock("@/lib/api/chat", () => ({
  abrirChat: vi.fn(async () => ({
    ok: true,
    userId: "ana",
    diario: {
      planoDe: () => ({
        id: planoAtual.voz ? "tutor" : "livre",
        voz: planoAtual.voz,
        playground: false,
        figuras: false,
        prioridade: planoAtual.voz ? 2 : 0,
        perguntasDia: planoAtual.voz ? 200 : 3,
      }),
      reservarPergunta: () => true,
      devolverPergunta,
      lerPerfil: () => ({ tom: "padrao", jeito: "", exemplos: false, figuras: false }),
      ler: lerChat,
      gravar,
      garantirGravado,
      registrarLog,
      bloqueioDe,
      modelosDesligadosAtuais: () => [],
    },
    chat,
  })),
}));

vi.mock("@/lib/tutor/kafox", () => ({
  escolherChamada: () => chamarModelo,
}));

vi.mock("@/lib/tutor/take-turn", () => ({ takeTurn }));
vi.mock("@/lib/api/manutencao", () => ({ freioManutencao: async () => null }));

// O disco das imagens fica de fora; a leitura e a limpeza do JPEG são as de verdade.
const gravarImagem = vi.hoisted(() => vi.fn(async () => {}));
const apagarImagens = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/diario/imagens", async (original) => ({
  ...(await original<typeof import("@/lib/diario/imagens")>()),
  gravarImagem,
  apagarImagens,
}));

import { POST } from "./route";
import { memoriaVazia, turnoVazio } from "@/lib/tutor/types";

beforeEach(() => {
  esquecerLimite("ana");
});

const provaAntiga = { items: [{ id: "q1", kind: "escrita" as const, stem: "1+1", choices: [], answer: "2", why: "soma" }] };
const chat = {
  id: "c1",
  title: "Frações",
  tituloManual: false,
  memoryRevision: 0,
  memoryCutoff: 0,
  exam: structuredClone(provaAntiga),
  messages: [] as MensagemChat[],
  cartoes: [],
  provas: [],
  memory: {},
  mindMap: [],
  createdAt: "2026-10-18T12:00:00.000Z",
  updatedAt: "2026-10-18T12:00:00.000Z",
  desenhos: {},
};

beforeEach(() => {
  lerChat.mockReset();
  lerChat.mockImplementation(() => chat);
});

describe("cancelar um turno", () => {
  beforeEach(() => {
    chat.exam = structuredClone(provaAntiga);
    chat.messages = [];
    chat.title = "Frações";
    chat.memory = {};
    chat.memoryRevision = 0;
    devolverPergunta.mockReset();
    gravar.mockReset();
    gravar.mockReturnValue(true);
    garantirGravado.mockReset();
    garantirGravado.mockResolvedValue(undefined);
    registrarLog.mockReset();
    chamarModelo.mockReset();
    chamarModelo.mockResolvedValue("ok");
    takeTurn.mockReset();
    bloqueioDe.mockReset();
    bloqueioDe.mockReturnValue(null);
    planoAtual.voz = false;
  });

  it("devolve a pergunta e mantém a prova anterior", async () => {
    const controle = new AbortController();
    takeTurn.mockImplementation(async (_sessao: unknown, _entrada: unknown, portas: { saveExam: (id: string, exam: unknown) => Promise<void> }) => {
      await portas.saveExam("c1", { items: [{ id: "q1", kind: "escrita", stem: "9", choices: [], answer: "9", why: "nova" }] });
      controle.abort();
      throw new Cancelado();
    });
    const resposta = await POST(
      new Request("http://localhost/api/chats/c1/turnos", {
        method: "POST",
        signal: controle.signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ input: { type: "fala", text: "explica de novo" } }),
      }),
      { params: Promise.resolve({ id: "c1" }) },
    );
    expect(resposta.status).toBe(499);
    expect(chat.exam).toEqual(provaAntiga);
    expect(devolverPergunta).toHaveBeenCalledWith("ana");
    expect(gravar).not.toHaveBeenCalled();
  });

  it("mantém o nome provisório se o modelo não fecha", async () => {
    chat.title = "Chat novo";
    const controle = new AbortController();
    takeTurn.mockImplementation(async () => {
      controle.abort();
      throw new Cancelado();
    });
    const resposta = await POST(
      new Request("http://localhost/api/chats/c1/turnos", {
        method: "POST",
        signal: controle.signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ input: { type: "fala", text: "O que é fotossíntese?" } }),
      }),
      { params: Promise.resolve({ id: "c1" }) },
    );
    expect(resposta.status).toBe(499);
    expect(chat.title).toBe("Fotossíntese");
    expect(gravar).toHaveBeenCalled();
  });

  it("não diz que a pergunta voltou se a devolução não entra no disco", async () => {
    const controle = new AbortController();
    garantirGravado.mockRejectedValue(new Error("disco"));
    takeTurn.mockImplementation(async () => {
      controle.abort();
      throw new Cancelado();
    });
    const resposta = await POST(
      new Request("http://localhost/api/chats/c1/turnos", {
        method: "POST",
        signal: controle.signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ input: { type: "fala", text: "explica de novo" } }),
      }),
      { params: Promise.resolve({ id: "c1" }) },
    );
    expect(resposta.status).toBe(503);
    expect(devolverPergunta).toHaveBeenCalledWith("ana");
    expect(chat.exam).toEqual(provaAntiga);
  });

  it("descarta gabarito provisório quando o modelo retorna erro", async () => {
    takeTurn.mockImplementation(async (_sessao: unknown, _entrada: unknown, portas: { saveExam: (id: string, exam: unknown) => Promise<void> }) => {
      await portas.saveExam("c1", { items: [{ id: "q2", kind: "escrita", stem: "3+3", choices: [], answer: "6", why: "soma" }] });
      return {
        turn: { ...turnoVazio(), mode: "erro", error: "O modelo falhou." },
        memory: memoriaVazia(),
        mindMap: [],
        falha: "indisponivel",
      };
    });
    const resposta = await POST(pedido(), { params: Promise.resolve({ id: "c1" }) });
    expect(resposta.status).toBe(502);
    expect(chat.exam).toEqual(provaAntiga);
    expect(chat.messages).toHaveLength(0);
    expect(registrarLog).toHaveBeenCalledWith("tutor-falha", "fala:indisponivel", expect.any(String));
  });

  it("só entrega a resposta depois de gravar", async () => {
    takeTurn.mockResolvedValue({
      turn: { ...turnoVazio(), mode: "explicar", explanation: "Um meio é uma de duas partes iguais." },
      memory: memoriaVazia(),
      mindMap: [],
    });
    const resposta = await POST(pedido(), { params: Promise.resolve({ id: "c1" }) });
    expect(resposta.status).toBe(200);
    expect(chat.messages).toHaveLength(2);
    expect(garantirGravado).toHaveBeenCalledOnce();
    expect(devolverPergunta).not.toHaveBeenCalled();
  });

  it("registra no admin falha de modelo mesmo quando o fallback responde", async () => {
    chamarModelo.mockRejectedValueOnce(Object.assign(new Error("indisponível"), { status: 503 }));
    takeTurn.mockImplementation(async (_sessao: unknown, _entrada: unknown, portas: { complete: (funcao: string, mensagens: unknown[], onPartial: () => void) => Promise<string> }) => {
      await portas.complete("triagem", [], () => {});
      return { turn: { ...turnoVazio(), mode: "explicar", explanation: "Fração é uma parte de um todo." }, memory: memoriaVazia(), mindMap: [] };
    });
    const resposta = await POST(pedido(), { params: Promise.resolve({ id: "c1" }) });
    expect(resposta.status).toBe(200);
    expect(registrarLog).toHaveBeenCalledWith("gateway", "[gateway] triagem openai/gpt-oss-20b (free): HTTP 503", expect.any(String));
    // Cada tentativa vira um registro de uso, sem texto da conversa; triagem é bastidor, sem nível.
    const usos = registrarLog.mock.calls.filter((chamada) => chamada[0] === "modelo").map((chamada) => [String(chamada[1]).replace(/\|\d+\|/, "|ms|"), chamada[2]]);
    expect(usos).toEqual([
      ["triagem|openai/gpt-oss-20b (free)|ms|falha|-", "ana"],
      ["triagem|openai/gpt-oss-20b (free)|ms|ok|-", "ana"],
    ]);
  });

  it("a escrita usa a cadeia do nível que o plano libera, decidido no servidor", async () => {
    takeTurn.mockImplementation(async (_sessao: unknown, _entrada: unknown, portas: { complete: (funcao: string, mensagens: unknown[]) => Promise<string> }) => {
      await portas.complete("escrita", []);
      return { turn: { ...turnoVazio(), mode: "explicar", explanation: "Fração é uma parte de um todo." }, memory: memoriaVazia(), mindMap: [] };
    });
    for (const [voz, primeiro, nivel] of [[false, "openai/gpt-oss-20b (free)", "yoka-leve"], [true, "deepseek-freemium (free)", "yoka-max"]] as const) {
      planoAtual.voz = voz;
      chamarModelo.mockClear();
      registrarLog.mockClear();
      const resposta = await POST(pedido(), { params: Promise.resolve({ id: "c1" }) });
      expect(resposta.status).toBe(200);
      expect((chamarModelo.mock.calls[0] as unknown[])[0]).toBe(primeiro);
      expect(registrarLog).toHaveBeenCalledWith("modelo", expect.stringContaining(`escrita|${primeiro}|`), "ana");
      expect(registrarLog).toHaveBeenCalledWith("modelo", expect.stringMatching(new RegExp(`\\|ok\\|${nivel}$`)), "ana");
    }
    planoAtual.voz = false;
  });

  it("não guarda a resposta se a pausa chega antes de gravar", async () => {
    bloqueioDe.mockReturnValue({ motivo: "Fora do combinado", ate: "2026-10-18T18:00:00.000Z" });
    takeTurn.mockResolvedValue({
      turn: { ...turnoVazio(), mode: "explicar", explanation: "Um meio é uma de duas partes iguais." },
      memory: memoriaVazia(),
      mindMap: [],
    });
    const resposta = await POST(pedido(), { params: Promise.resolve({ id: "c1" }) });
    expect(resposta.status).toBe(403);
    const corpo = await resposta.json();
    expect(corpo).toMatchObject({
      error: { code: "BLOQUEIO", motivo: "Fora do combinado", ate: "2026-10-18T18:00:00.000Z" },
    });
    expect(corpo.error.nomeGuardado).toBeUndefined();
    expect(chat.messages).toEqual([]);
    expect(chat.exam).toEqual(provaAntiga);
    expect(devolverPergunta).toHaveBeenCalledWith("ana");
    expect(gravar).not.toHaveBeenCalled();
  });

  it("mantém o nome provisório se a pausa chega depois de gravá-lo", async () => {
    chat.title = "Chat novo";
    bloqueioDe.mockReturnValue({ motivo: "Fora do combinado", ate: null });
    takeTurn.mockResolvedValue({
      turn: { ...turnoVazio(), mode: "explicar", explanation: "A fotossíntese usa luz." },
      memory: memoriaVazia(),
      mindMap: [],
    });
    const resposta = await POST(
      new Request("http://localhost/api/chats/c1/turnos", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ input: { type: "fala", text: "explica fotossíntese" } }),
      }),
      { params: Promise.resolve({ id: "c1" }) },
    );
    expect(resposta.status).toBe(403);
    expect(await resposta.json()).toMatchObject({ error: { code: "BLOQUEIO", nomeGuardado: true } });
    expect(chat.title).toBe("Fotossíntese");
    expect(chat.messages).toEqual([]);
    expect(devolverPergunta).toHaveBeenCalledWith("ana");
  });

  it("desfaz a resposta se o disco falha", async () => {
    takeTurn.mockResolvedValue({
      turn: { ...turnoVazio(), mode: "explicar", explanation: "Um meio é uma de duas partes iguais." },
      memory: memoriaVazia(),
      mindMap: [],
    });
    garantirGravado.mockRejectedValue(new Error("disco"));
    const resposta = await POST(pedido(), { params: Promise.resolve({ id: "c1" }) });
    expect(resposta.status).toBe(503);
    expect(chat.messages).toEqual([]);
    expect(chat.exam).toEqual(provaAntiga);
    expect(devolverPergunta).toHaveBeenCalledWith("ana");
  });

  it("não chama o modelo se o nome provisório não entra no disco", async () => {
    chat.title = "Chat novo";
    garantirGravado.mockRejectedValue(new Error("disco"));
    takeTurn.mockResolvedValue({
      turn: { ...turnoVazio(), mode: "explicar", explanation: "A fotossíntese usa luz." },
      memory: memoriaVazia(),
      mindMap: [],
    });
    const resposta = await POST(
      new Request("http://localhost/api/chats/c1/turnos", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ input: { type: "fala", text: "explica fotossíntese" } }),
      }),
      { params: Promise.resolve({ id: "c1" }) },
    );
    expect(resposta.status).toBe(503);
    expect(await resposta.json()).toMatchObject({
      error: { message: expect.stringMatching(/^Não consegui guardar o nome do chat/) },
    });
    expect(chat.title).toBe("Chat novo");
    expect(takeTurn).not.toHaveBeenCalled();
    expect(devolverPergunta).toHaveBeenCalledWith("ana");
  });
});

describe("resposta progressiva", () => {
  beforeEach(() => {
    chat.exam = structuredClone(provaAntiga);
    chat.messages = [];
    chat.title = "Frações";
    gravar.mockReset();
    gravar.mockReturnValue(true);
    garantirGravado.mockReset();
    garantirGravado.mockResolvedValue(undefined);
    takeTurn.mockReset();
    bloqueioDe.mockReset();
    bloqueioDe.mockReturnValue(null);
    planoAtual.voz = false;
  });

  it("publica texto provisório e confirma o chat somente após gravar", async () => {
    takeTurn.mockImplementation(async (_sessao: unknown, _entrada: unknown, portas: { onWriting?: (texto: string) => void }) => {
      portas.onWriting?.("Um meio é uma parte de duas.");
      return {
        turn: { ...turnoVazio(), mode: "explicar", explanation: "Um meio é uma parte de duas." },
        memory: memoriaVazia(),
        mindMap: [],
      };
    });
    const resposta = await POST(pedidoFluxo(), { params: Promise.resolve({ id: "c1" }) });
    const eventos = (await resposta.text()).trim().split("\n").map((linha) => JSON.parse(linha));
    expect(eventos.map((evento) => evento.type)).toEqual(["start", "preview", "final"]);
    expect(eventos[1].text).toBe("Um meio é uma parte de duas.");
    expect(eventos[2].chat.messages).toHaveLength(2);
    expect(garantirGravado).toHaveBeenCalledOnce();
  });

  it("retira a prévia e comunica falha se a resposta não foi persistida", async () => {
    garantirGravado.mockRejectedValue(new Error("disco"));
    takeTurn.mockImplementation(async (_sessao: unknown, _entrada: unknown, portas: { onWriting?: (texto: string) => void }) => {
      portas.onWriting?.("Um meio é uma parte de duas.");
      return {
        turn: { ...turnoVazio(), mode: "explicar", explanation: "Um meio é uma parte de duas." },
        memory: memoriaVazia(),
        mindMap: [],
      };
    });
    const resposta = await POST(pedidoFluxo(), { params: Promise.resolve({ id: "c1" }) });
    const eventos = (await resposta.text()).trim().split("\n").map((linha) => JSON.parse(linha));
    expect(eventos.map((evento) => evento.type)).toEqual(["start", "preview", "error"]);
    expect(eventos.at(-1)).toMatchObject({ status: 503, error: { code: "INTERNO" } });
    expect(chat.messages).toEqual([]);
  });

  it("publica as etapas do turno no fluxo, sem repetir a mesma seguida", async () => {
    takeTurn.mockImplementation(async (_sessao: unknown, _entrada: unknown, portas: { onEtapa?: (etapa: { id: string; detalhe?: string }) => void; onWriting?: (texto: string) => void }) => {
      portas.onEtapa?.({ id: "entender" });
      portas.onEtapa?.({ id: "buscar", detalhe: "frações" });
      portas.onEtapa?.({ id: "escrever", detalhe: "com 2 fontes" });
      portas.onEtapa?.({ id: "escrever", detalhe: "com 2 fontes" });
      portas.onWriting?.("Um meio é uma parte de duas.");
      portas.onEtapa?.({ id: "revisar" });
      return {
        turn: { ...turnoVazio(), mode: "explicar", explanation: "Um meio é uma parte de duas." },
        memory: memoriaVazia(),
        mindMap: [],
      };
    });
    const resposta = await POST(pedidoFluxo(), { params: Promise.resolve({ id: "c1" }) });
    const eventos = (await resposta.text()).trim().split("\n").map((linha) => JSON.parse(linha));
    expect(eventos.map((evento) => evento.type)).toEqual(["start", "etapa", "etapa", "etapa", "preview", "etapa", "final"]);
    expect(eventos.filter((evento) => evento.type === "etapa").map((evento) => evento.etapa)).toEqual([
      { id: "entender" },
      { id: "buscar", detalhe: "frações" },
      { id: "escrever", detalhe: "com 2 fontes" },
      { id: "revisar" },
    ]);
  });

  it("sem NDJSON, a rota não pede etapas e responde JSON como antes", async () => {
    takeTurn.mockResolvedValue({
      turn: { ...turnoVazio(), mode: "explicar", explanation: "Um meio." },
      memory: memoriaVazia(),
      mindMap: [],
    });
    const resposta = await POST(new Request("http://localhost/api/chats/c1/turnos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ input: { type: "fala", text: "explica de novo" } }),
    }), { params: Promise.resolve({ id: "c1" }) });
    expect(resposta.headers.get("content-type")).toMatch(/application\/json/);
    const portas = takeTurn.mock.calls[0]?.[2] as { onEtapa?: unknown };
    expect(portas.onEtapa).toBeUndefined();
  });

  it("o tutor sabe que a resposta anterior já trouxe playground e figura", async () => {
    chat.messages = [
      { id: "a1", role: "aluno", text: "pressão de um gás" },
      {
        id: "t1",
        role: "tutor",
        text: "Mais partículas, mais choques.",
        turn: turnoVazio({ mode: "explicar", playground: { title: "Partículas e pressão", html: "<p>x</p>" }, figura: "<svg></svg>" }),
      },
    ];
    takeTurn.mockResolvedValue({
      turn: { ...turnoVazio(), mode: "explicar", explanation: "Ok." },
      memory: memoriaVazia(),
      mindMap: [],
    });
    await POST(pedidoFluxo(), { params: Promise.resolve({ id: "c1" }) }).then((resposta) => resposta.text());
    const sessao = takeTurn.mock.calls[0]?.[0] as { recent: { role: string; text: string; playground?: string; figura?: boolean }[] };
    expect(sessao.recent).toEqual([
      { role: "aluno", text: "pressão de um gás" },
      { role: "tutor", text: "Mais partículas, mais choques.", playground: "Partículas e pressão", figura: true },
    ]);
  });

  it("recusa corpo acima do limite antes de chamar o modelo", async () => {
    const resposta = await POST(new Request("http://localhost/api/chats/c1/turnos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ input: { type: "fala", text: "x".repeat(300_000) } }),
    }), { params: Promise.resolve({ id: "c1" }) });
    expect(resposta.status).toBe(413);
    expect(takeTurn).not.toHaveBeenCalled();
  });

  it("aceita o limite permitido de respostas Unicode da prova", async () => {
    takeTurn.mockResolvedValue({
      turn: { ...turnoVazio(), mode: "corrigir", explanation: "", shownAnswers: [] },
      memory: memoriaVazia(),
      mindMap: [],
    });
    const resposta = await POST(new Request("http://localhost/api/chats/c1/turnos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ input: {
        type: "tentativa",
        answers: Array.from({ length: 20 }, (_, i) => ({ id: `q${i}`, text: "😀".repeat(1000) })),
      } }),
    }), { params: Promise.resolve({ id: "c1" }) });
    expect(resposta.status).toBe(200);
    expect(takeTurn).toHaveBeenCalledOnce();
  });
});

describe("turnos simultâneos", () => {
  beforeEach(() => {
    chat.exam = structuredClone(provaAntiga);
    chat.messages = [];
    chat.title = "Frações";
    chat.memory = {};
    chat.memoryRevision = 0;
    chat.memoryCutoff = 0;
    devolverPergunta.mockReset();
    gravar.mockReset();
    gravar.mockReturnValue(true);
    garantirGravado.mockReset();
    garantirGravado.mockResolvedValue(undefined);
    takeTurn.mockReset();
    bloqueioDe.mockReset();
    bloqueioDe.mockReturnValue(null);
    planoAtual.voz = false;
  });

  it("recusa uma segunda pergunta no mesmo chat até a primeira terminar", async () => {
    let avisarInicio!: () => void;
    let concluirPrimeiro!: () => void;
    const iniciou = new Promise<void>((resolver) => { avisarInicio = resolver; });
    const aguardando = new Promise<void>((resolver) => { concluirPrimeiro = resolver; });
    const resultado = () => ({
      turn: { ...turnoVazio(), mode: "explicar", explanation: "Um meio é uma parte de duas." },
      memory: memoriaVazia(),
      mindMap: [],
    });
    takeTurn.mockImplementationOnce(async () => {
      avisarInicio();
      await aguardando;
      return resultado();
    }).mockImplementation(async () => resultado());

    const primeiro = POST(pedido(), { params: Promise.resolve({ id: "c1" }) });
    await iniciou;
    const segundo = await POST(pedido(), { params: Promise.resolve({ id: "c1" }) });
    expect(segundo.status).toBe(409);
    expect(chat.messages).toHaveLength(0);
    expect(takeTurn).toHaveBeenCalledOnce();

    concluirPrimeiro();
    expect((await primeiro).status).toBe(200);
    expect((await POST(pedido(), { params: Promise.resolve({ id: "c1" }) })).status).toBe(200);
    expect(chat.messages).toHaveLength(4);
  });

  it("espera um cancelamento em curso antes de aceitar a nova pergunta", async () => {
    const controle = new AbortController();
    let avisarInicio!: () => void;
    let concluirPrimeiro!: () => void;
    const iniciou = new Promise<void>((resolver) => { avisarInicio = resolver; });
    const aguardando = new Promise<void>((resolver) => { concluirPrimeiro = resolver; });
    takeTurn.mockImplementationOnce(async () => {
      avisarInicio();
      await aguardando;
      throw new Cancelado();
    }).mockResolvedValue({
      turn: { ...turnoVazio(), mode: "explicar", explanation: "Agora explico de outro jeito." },
      memory: memoriaVazia(),
      mindMap: [],
    });
    const primeiro = POST(new Request("http://localhost/api/chats/c1/turnos", {
      method: "POST",
      signal: controle.signal,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ input: { type: "fala", text: "primeira pergunta" } }),
    }), { params: Promise.resolve({ id: "c1" }) });
    await iniciou;
    controle.abort();
    const segundo = POST(pedido(), { params: Promise.resolve({ id: "c1" }) });
    await new Promise((resolver) => setTimeout(resolver, 30));
    concluirPrimeiro();
    expect((await primeiro).status).toBe(499);
    expect((await segundo).status).toBe(200);
    expect(chat.messages).toHaveLength(2);
  });

  it("preserva um desenho salvo enquanto o tutor prepara a resposta", async () => {
    let avisarInicio!: () => void;
    let concluir!: () => void;
    const iniciou = new Promise<void>((resolver) => { avisarInicio = resolver; });
    const aguardando = new Promise<void>((resolver) => { concluir = resolver; });
    takeTurn.mockImplementation(async () => {
      avisarInicio();
      await aguardando;
      return {
        turn: { ...turnoVazio(), mode: "explicar", explanation: "Agora vamos praticar." },
        memory: memoriaVazia(),
        mindMap: [],
      };
    });
    const respostaPendente = POST(pedido(), { params: Promise.resolve({ id: "c1" }) });
    await iniciou;
    lerChat.mockReturnValue({ ...chat, desenhos: { mapa: [] } });
    concluir();
    const resposta = await respostaPendente;
    expect(resposta.status).toBe(200);
    expect((await resposta.json()).chat).toMatchObject({ desenhos: { mapa: [] }, messages: [{ role: "aluno" }, { role: "tutor" }] });
  });

  it("falha de disco não restaura uma memória que a pessoa acabou de apagar", async () => {
    chat.memory = { ...memoriaVazia(), subject: "frações", summary: "metades" };
    let avisarGravacao!: () => void;
    let falharGravacao!: (erro: Error) => void;
    const gravando = new Promise<void>((_resolver, rejeitar) => { falharGravacao = rejeitar; });
    const iniciouGravacao = new Promise<void>((resolver) => { avisarGravacao = resolver; });
    garantirGravado.mockImplementationOnce(() => {
      avisarGravacao();
      return gravando;
    }).mockResolvedValue(undefined);
    takeTurn.mockResolvedValue({
      turn: { ...turnoVazio(), mode: "explicar", explanation: "As partes iguais formam a fração." },
      memory: { ...memoriaVazia(), subject: "frações", summary: "metades e quartos" },
      mindMap: [],
    });
    const respostaPendente = POST(pedido(), { params: Promise.resolve({ id: "c1" }) });
    await iniciouGravacao;
    chat.memory = memoriaVazia();
    chat.memoryRevision = 1;
    chat.memoryCutoff = chat.messages.length;
    falharGravacao(new Error("disco"));
    expect((await respostaPendente).status).toBe(503);
    expect(chat.memory).toEqual(memoriaVazia());
    expect(chat.messages).toHaveLength(0);
    expect(chat.memoryCutoff).toBe(0);
  });
});

describe("corte da voz", () => {
  beforeEach(() => {
    chat.messages = [];
    chat.title = "Frações";
    chat.memory = {};
    planoAtual.voz = true;
    devolverPergunta.mockReset();
    gravar.mockReset();
    gravar.mockReturnValue(true);
    garantirGravado.mockReset();
    garantirGravado.mockResolvedValue(undefined);
    takeTurn.mockReset();
    bloqueioDe.mockReset();
    bloqueioDe.mockReturnValue(null);
    takeTurn.mockResolvedValue({
      turn: { ...turnoVazio(), mode: "explicar", explanation: "Foi em 1789.", speechText: "Foi em mil setecentos e oitenta e nove." },
      memory: memoriaVazia(),
      mindMap: [],
    });
  });

  it("usa a fala salva e ignora um texto de corte vindo do navegador", async () => {
    chat.messages = [{
      id: "t1",
      role: "tutor",
      text: "A queda foi em 1789, com os detalhes da aula.",
      turn: turnoVazio({ mode: "explicar", speechText: "A Bastilha caiu em mil setecentos e oitenta e nove." }),
    }];
    const resposta = await POST(new Request("http://localhost/api/chats/c1/turnos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        input: {
          type: "voz",
          text: "era a Bastilha",
          cortou: true,
          falaEmCurso: "INJETADO pelo navegador",
        },
      }),
    }), { params: Promise.resolve({ id: "c1" }) });
    expect(resposta.status).toBe(200);
    const sessao = takeTurn.mock.calls[0]?.[0] as { falaEmCurso?: string; recent: { text: string }[] };
    expect(sessao.falaEmCurso).toBe("A Bastilha caiu em mil setecentos e oitenta e nove.");
    expect(sessao.recent.map((linha) => linha.text).join("\n")).not.toContain("INJETADO");
  });

  it("sem corte não leva a fala que estava no ar", async () => {
    chat.messages = [{
      id: "t1",
      role: "tutor",
      text: "A queda foi em 1789.",
      turn: turnoVazio({ mode: "explicar", speechText: "A Bastilha caiu em mil setecentos e oitenta e nove." }),
    }];
    const resposta = await POST(new Request("http://localhost/api/chats/c1/turnos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ input: { type: "voz", text: "continua", cortou: false } }),
    }), { params: Promise.resolve({ id: "c1" }) });
    expect(resposta.status).toBe(200);
    const sessao = takeTurn.mock.calls[0]?.[0] as { falaEmCurso?: string };
    expect(sessao.falaEmCurso).toBeUndefined();
  });
});

function pedido() {
  return new Request("http://localhost/api/chats/c1/turnos", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ input: { type: "fala", text: "explica de novo" } }),
  });
}

describe("histórico da correção", () => {
  it("devolve a data da correção gravada sem alterar a criação da prova", async () => {
    const aula = {
      ...chat,
      exam: { provaId: "p1", items: provaAntiga.items },
      provas: [{
        id: "p1", createdAt: "2026-10-18T12:00:00.000Z",
        items: [{ id: "q1", kind: "escrita" as const, stem: "1+1", choices: [] }],
        respostas: null, resultados: null, score: null, praise: "", critique: "",
      }],
    };
    lerChat.mockImplementation(() => aula);
    gravar.mockReset();
    gravar.mockReturnValue(true);
    garantirGravado.mockReset();
    garantirGravado.mockResolvedValue(undefined);
    bloqueioDe.mockReturnValue(null);
    takeTurn.mockReset();
    takeTurn.mockResolvedValue({
      turn: { ...turnoVazio(), mode: "corrigir", explanation: "2", shownAnswers: [] },
      memory: memoriaVazia(), mindMap: [],
      correcao: {
        provaId: "p1", respostas: [{ id: "q1", text: "2" }],
        resultados: [{ id: "q1", status: "certa", answer: "2", explanation: "soma" }],
        score: 1, praise: "", critique: "",
      },
    });
    const antes = Date.now();
    const resposta = await POST(new Request("http://localhost/api/chats/c1/turnos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ input: { type: "tentativa", answers: [{ id: "q1", text: "2" }] } }),
    }), { params: Promise.resolve({ id: "c1" }) });
    const depois = Date.now();
    expect(resposta.status).toBe(200);
    const corpo = await resposta.json();
    const corrigida = corpo.chat.provas[0];
    expect(corrigida.createdAt).toBe("2026-10-18T12:00:00.000Z");
    expect(Date.parse(corrigida.correctedAt)).toBeGreaterThanOrEqual(antes);
    expect(Date.parse(corrigida.correctedAt)).toBeLessThanOrEqual(depois);
    expect(aula.provas[0]).toMatchObject({ correctedAt: corrigida.correctedAt, score: 1 });
    expect(garantirGravado).toHaveBeenCalled();
  });
});

function pedidoFluxo() {
  return new Request("http://localhost/api/chats/c1/turnos", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/x-ndjson" },
    body: JSON.stringify({ input: { type: "fala", text: "explica de novo" } }),
  });
}

describe("conversa por voz em tempo real", () => {
  const respostaDaVoz = () => ({
    turn: { ...turnoVazio(), mode: "explicar", explanation: "Um gás nobre quase não reage.", speechText: "[calma] Um gás nobre quase não reage." },
    memory: memoriaVazia(),
    mindMap: [],
  });
  const voz = (text: string, signal?: AbortSignal) => new Request("http://localhost/api/chats/c1/turnos", {
    method: "POST",
    ...(signal ? { signal } : {}),
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ input: { type: "voz", text } }),
  });

  beforeEach(() => {
    chat.messages = [];
    chat.title = "Química";
    chat.memory = {};
    chat.memoryRevision = 0;
    planoAtual.voz = true;
    devolverPergunta.mockReset();
    gravar.mockReset();
    gravar.mockReturnValue(true);
    garantirGravado.mockReset();
    garantirGravado.mockResolvedValue(undefined);
    registrarLog.mockReset();
    chamarModelo.mockReset();
    chamarModelo.mockResolvedValue("ok");
    takeTurn.mockReset();
    bloqueioDe.mockReset();
    bloqueioDe.mockReturnValue(null);
  });

  it("corte e reenvio rápido: o pedido novo espera o corte chegar ao anterior em vez de 409", async () => {
    const controle = new AbortController();
    let avisarInicio!: () => void;
    const iniciou = new Promise<void>((resolver) => { avisarInicio = resolver; });
    takeTurn.mockImplementationOnce(async (_sessao: unknown, _entrada: unknown, portas: { signal: AbortSignal }) => {
      avisarInicio();
      await new Promise((_resolver, rejeitar) => {
        portas.signal.addEventListener("abort", () => rejeitar(new Cancelado()), { once: true });
      });
    }).mockImplementation(async () => respostaDaVoz());

    const primeiro = POST(voz("o que é", controle.signal), { params: Promise.resolve({ id: "c1" }) });
    await iniciou;
    // O navegador cortou e já mandou o texto junto; o servidor só vê o corte um pouco depois.
    const segundo = POST(voz("o que é um gás nobre?"), { params: Promise.resolve({ id: "c1" }) });
    await new Promise((resolver) => setTimeout(resolver, 60));
    controle.abort();

    expect((await primeiro).status).toBe(499);
    expect((await segundo).status).toBe(200);
    // O turno cortado não entra no chat e devolve a pergunta; o novo entra uma vez só.
    expect(devolverPergunta).toHaveBeenCalledTimes(1);
    expect(chat.messages.map((mensagem) => mensagem.text)).toEqual(["o que é um gás nobre?", "Um gás nobre quase não reage."]);
    expect(takeTurn).toHaveBeenCalledTimes(2);
  });

  it("um turno de voz vivo, sem corte, ainda recebe 409 depois da espera curta", async () => {
    let avisarInicio!: () => void;
    let concluirPrimeiro!: () => void;
    const iniciou = new Promise<void>((resolver) => { avisarInicio = resolver; });
    const aguardando = new Promise<void>((resolver) => { concluirPrimeiro = resolver; });
    takeTurn.mockImplementationOnce(async () => {
      avisarInicio();
      await aguardando;
      return respostaDaVoz();
    });
    const primeiro = POST(voz("o que é um gás nobre?"), { params: Promise.resolve({ id: "c1" }) });
    await iniciou;
    const inicio = Date.now();
    const segundo = await POST(voz("e o argônio?"), { params: Promise.resolve({ id: "c1" }) });
    expect(segundo.status).toBe(409);
    expect(Date.now() - inicio).toBeGreaterThanOrEqual(1_400);
    expect(takeTurn).toHaveBeenCalledOnce();
    concluirPrimeiro();
    expect((await primeiro).status).toBe(200);
  }, 10_000);

  it("a escrita da voz vai para a cadeia rápida da voz; outro tipo de turno não liga isso", async () => {
    takeTurn.mockImplementation(async (_sessao: unknown, _entrada: unknown, portas: { complete: (funcao: string, mensagens: unknown[], onPartial?: unknown, extra?: { voz?: boolean }) => Promise<string> }) => {
      await portas.complete("escrita", [], undefined, { voz: true });
      return respostaDaVoz();
    });
    expect((await POST(voz("o que é um gás nobre?"), { params: Promise.resolve({ id: "c1" }) })).status).toBe(200);
    expect((chamarModelo.mock.calls[0] as unknown[])[0]).toBe("openai/gpt-oss-120b (free)");
    expect(registrarLog).toHaveBeenCalledWith("modelo", expect.stringMatching(/^escrita\|openai\/gpt-oss-120b \(free\)\|\d+\|ok\|voz$/), "ana");

    chamarModelo.mockClear();
    registrarLog.mockClear();
    expect((await POST(pedido(), { params: Promise.resolve({ id: "c1" }) })).status).toBe(200);
    // Turno escrito no plano Tutor: vale o nível (yoka-max), mesmo que o pedido diga voz.
    expect((chamarModelo.mock.calls[0] as unknown[])[0]).toBe("deepseek-freemium (free)");
    expect(registrarLog).toHaveBeenCalledWith("modelo", expect.stringMatching(/\|ok\|yoka-max$/), "ana");
  });
});

describe("pergunta com imagem", () => {
  const seg = (marcador: number, corpo: number[]) => Buffer.from([0xff, marcador, (corpo.length + 2) >> 8, (corpo.length + 2) & 0xff, ...corpo]);
  // JPEG mínimo com EXIF ("GPS") que o servidor tem de tirar.
  const jpegComExif = Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    seg(0xe1, [...Buffer.from("Exif\0\0GPS-23.5,-46.6")]),
    seg(0xc0, [8, 0, 100, 0, 200, 1, 1, 0x11, 0]),
    seg(0xda, [1, 1, 0, 0, 0x3f, 0]),
    Buffer.from([0x12, 0x34, 0xff, 0xd9]),
  ]);
  const comImagem = (input: Record<string, unknown>) => new Request("http://localhost/api/chats/c1/turnos", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ input }),
  });
  const contexto = { params: Promise.resolve({ id: "c1" }) };
  const resultadoComImagem = () => ({
    turn: { ...turnoVazio(), mode: "explicar", explanation: "x = 4", speechText: "x vale quatro" },
    memory: memoriaVazia(),
    mindMap: [],
    imagemDescricao: "Texto na imagem: 2x + 3 = 11",
  });

  beforeEach(() => {
    chat.messages = [];
    chat.title = "Frações";
    chat.memoryRevision = 0;
    takeTurn.mockReset();
    takeTurn.mockResolvedValue(resultadoComImagem());
    devolverPergunta.mockReset();
    gravar.mockReset();
    gravar.mockReturnValue(true);
    garantirGravado.mockReset();
    garantirGravado.mockResolvedValue(undefined);
    gravarImagem.mockReset();
    gravarImagem.mockResolvedValue(undefined);
    apagarImagens.mockReset();
    bloqueioDe.mockReturnValue(null);
  });

  it("limpa o EXIF, manda ao tutor, guarda a imagem e a descrição junto da fala", async () => {
    const resposta = await POST(comImagem({ type: "fala", text: "como resolvo?", imagem: jpegComExif.toString("base64") }), contexto);
    expect(resposta.status).toBe(200);
    const entrada = takeTurn.mock.calls[0]?.[1] as { imagem: string };
    const enviada = Buffer.from(entrada.imagem, "base64");
    expect(enviada.toString("latin1")).not.toContain("GPS");
    expect(enviada.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
    expect(gravarImagem).toHaveBeenCalledTimes(1);
    const [dono, id, bytes] = gravarImagem.mock.calls[0] as unknown as [string, string, Buffer];
    expect(dono).toBe("ana");
    expect(bytes.equals(enviada)).toBe(true);
    const aluno = chat.messages.find((mensagem) => mensagem.role === "aluno");
    expect(aluno).toMatchObject({ text: "como resolvo?", imagem: { id, descricao: "Texto na imagem: 2x + 3 = 11" } });
    const corpo = await resposta.json();
    expect(corpo.chat.messages[0].imagem).toEqual({ id, descricao: "Texto na imagem: 2x + 3 = 11" });
  });

  it("aceita imagem sem texto, mas recusa fala vazia sem imagem", async () => {
    expect((await POST(comImagem({ type: "fala", text: "", imagem: jpegComExif.toString("base64") }), contexto)).status).toBe(200);
    takeTurn.mockClear();
    expect((await POST(comImagem({ type: "fala", text: "   " }), contexto)).status).toBe(400);
    expect(takeTurn).not.toHaveBeenCalled();
  });

  it("imagem grande (acima do teto de texto) passa; texto do mesmo tamanho, não", async () => {
    const grande = Buffer.concat([jpegComExif.subarray(0, jpegComExif.length - 2), Buffer.alloc(600_000, 0x11), Buffer.from([0xff, 0xd9])]);
    expect((await POST(comImagem({ type: "fala", text: "olha", imagem: grande.toString("base64") }), contexto)).status).toBe(200);
    expect((await POST(comImagem({ type: "fala", text: "x".repeat(4000), lixo: "y".repeat(600_000) }), contexto)).status).toBe(413);
  });

  it("imagem acima de 1,5 MB é recusada", async () => {
    const enorme = Buffer.concat([jpegComExif.subarray(0, jpegComExif.length - 2), Buffer.alloc(1_600_000, 0x11), Buffer.from([0xff, 0xd9])]);
    const resposta = await POST(comImagem({ type: "fala", text: "olha", imagem: enorme.toString("base64") }), contexto);
    expect([400, 413]).toContain(resposta.status);
    expect(takeTurn).not.toHaveBeenCalled();
  });

  it("recusa o que não é JPEG antes de gastar a pergunta ou chamar o modelo", async () => {
    const png = Buffer.from("\x89PNG\r\n\x1a\n0000000000", "latin1").toString("base64");
    const resposta = await POST(comImagem({ type: "fala", text: "olha", imagem: png }), contexto);
    expect(resposta.status).toBe(400);
    expect((await resposta.json()).error.message).toMatch(/Não consegui abrir essa imagem/);
    expect(takeTurn).not.toHaveBeenCalled();
    expect(gravarImagem).not.toHaveBeenCalled();
  });

  it("imagem que não grava devolve a pergunta e não mexe no chat", async () => {
    gravarImagem.mockRejectedValueOnce(new Error("disco cheio"));
    const resposta = await POST(comImagem({ type: "fala", text: "olha", imagem: jpegComExif.toString("base64") }), contexto);
    expect(resposta.status).toBe(503);
    expect(devolverPergunta).toHaveBeenCalledWith("ana");
    expect(gravar).not.toHaveBeenCalled();
    expect(chat.messages).toEqual([]);
  });

  it("chat que não grava apaga a imagem que já tinha ido para o disco", async () => {
    garantirGravado.mockRejectedValueOnce(new Error("falhou"));
    const resposta = await POST(comImagem({ type: "fala", text: "olha", imagem: jpegComExif.toString("base64") }), contexto);
    expect(resposta.status).toBe(503);
    const id = (gravarImagem.mock.calls[0] as unknown as [string, string])[1];
    expect(apagarImagens).toHaveBeenCalledWith("ana", [id]);
    expect(chat.messages.some((mensagem) => mensagem.imagem)).toBe(false);
  });

  it("turno que falha não grava a imagem", async () => {
    takeTurn.mockResolvedValue({ turn: { ...turnoVazio(), mode: "erro", error: "Não consegui ler a imagem agora." }, memory: memoriaVazia(), mindMap: [], falha: "indisponivel" });
    const resposta = await POST(comImagem({ type: "fala", text: "olha", imagem: jpegComExif.toString("base64") }), contexto);
    expect(resposta.status).toBe(502);
    expect(gravarImagem).not.toHaveBeenCalled();
    expect(devolverPergunta).toHaveBeenCalledWith("ana");
  });

  it("nos turnos seguintes o tutor lê a descrição da imagem anterior", async () => {
    chat.messages = [
      { id: "m1", role: "aluno", text: "olha isso", imagem: { id: "11111111-2222-4333-8444-555555555555", descricao: "Texto na imagem: 2x + 3 = 11" } },
      { id: "m2", role: "tutor", text: "x = 4", turn: { ...turnoVazio(), mode: "explicar", explanation: "x = 4" } },
    ] as MensagemChat[];
    await POST(comImagem({ type: "fala", text: "e se fosse 13?" }), contexto);
    const sessao = takeTurn.mock.calls[0]?.[0] as { recent: { role: string; text: string }[] };
    expect(sessao.recent[0]?.text).toBe("olha isso\n\n[Imagem enviada pelo aluno]\nTexto na imagem: 2x + 3 = 11");
  });
});
