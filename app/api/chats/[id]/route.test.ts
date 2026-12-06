import { beforeEach, describe, expect, it, vi } from "vitest";

const apagarConfirmado = vi.hoisted(() => vi.fn());
const usuarioId = vi.hoisted(() => vi.fn(async (): Promise<string | null> => "ana"));
const abrirChat = vi.hoisted(() => vi.fn());

vi.mock("@/lib/identidade/sessao", () => ({ usuarioId }));
vi.mock("@/lib/api/chat", () => ({ abrirChat }));
const apagarImagens = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/diario/imagens", async (original) => ({
  ...(await original<typeof import("@/lib/diario/imagens")>()),
  apagarImagens,
}));

import { DELETE, GET, PATCH } from "./route";

describe("exclusão de chat", () => {
  beforeEach(() => {
    apagarConfirmado.mockReset();
    usuarioId.mockResolvedValue("ana");
    abrirChat.mockReset();
    abrirChat.mockResolvedValue({
      ok: true,
      userId: "ana",
      chat: { id: "c1" },
      diario: { apagarConfirmado },
    });
  });

  it("lê o chat sem cache e com as mensagens", async () => {
    abrirChat.mockResolvedValue({
      ok: true,
      userId: "ana",
      chat: {
        id: "c1",
        title: "Fotossíntese",
        messages: [{ id: "m1", role: "aluno", text: "o que é?" }],
        provas: [],
        desafios: [],
        cartoes: [],
        desenhos: {},
        desafioSalas: [],
        memory: {},
        mindMap: [],
        createdAt: "2026-10-18T12:00:00.000Z",
        updatedAt: "2026-10-18T12:00:00.000Z",
      },
      diario: {},
    });
    const resposta = await GET(new Request("http://localhost/api/chats/c1"), {
      params: Promise.resolve({ id: "c1" }),
    });
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("cache-control")).toBe("no-store");
    expect((await import("./route")).dynamic).toBe("force-dynamic");
    const corpo = await resposta.json() as { chat: { messages: { id: string }[] } };
    expect(corpo.chat.messages).toEqual([{ id: "m1", role: "aluno", text: "o que é?" }]);
  });

  it("sem sessão não tenta excluir", async () => {
    usuarioId.mockResolvedValue(null);
    const resposta = await DELETE(new Request("http://localhost/api/chats/c1", { method: "DELETE" }), {
      params: Promise.resolve({ id: "c1" }),
    });
    expect(resposta.status).toBe(401);
    expect(apagarConfirmado).not.toHaveBeenCalled();
  });

  it("falha de gravação não é confirmada como exclusão", async () => {
    apagarConfirmado.mockRejectedValue(new Error("disco"));
    const resposta = await DELETE(new Request("http://localhost/api/chats/c1", { method: "DELETE" }), {
      params: Promise.resolve({ id: "c1" }),
    });
    expect(resposta.status).toBe(503);
    expect(await resposta.json()).toMatchObject({ error: { code: "INTERNO" } });
  });

  it("só devolve 204 depois que a exclusão foi gravada", async () => {
    let avisarInicio!: () => void;
    let confirmar!: (valor: boolean) => void;
    const iniciou = new Promise<void>((resolver) => { avisarInicio = resolver; });
    const gravando = new Promise<boolean>((resolver) => { confirmar = resolver; });
    apagarConfirmado.mockImplementation(() => {
      avisarInicio();
      return gravando;
    });
    let terminou = false;
    const pendente = DELETE(new Request("http://localhost/api/chats/c1", { method: "DELETE" }), {
      params: Promise.resolve({ id: "c1" }),
    }).then((resposta) => { terminou = true; return resposta; });
    await iniciou;
    expect(terminou).toBe(false);
    confirmar(true);
    expect((await pendente).status).toBe(204);
  });

  it("edição concorrente não confirma um chat já apagado", async () => {
    abrirChat.mockResolvedValue({
      ok: true,
      userId: "ana",
      chat: {
        id: "c1", title: "Antigo", tituloManual: false,
        createdAt: "2026-10-18T12:00:00.000Z", updatedAt: "2026-10-18T12:00:00.000Z",
        memory: {}, mindMap: [], messages: [], provas: [], cartoes: [], desenhos: {},
      },
      diario: { confirmarEdicao: async () => false },
    });
    const resposta = await PATCH(new Request("http://localhost/api/chats/c1", {
      method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: "Novo" }),
    }), { params: Promise.resolve({ id: "c1" }) });
    expect(resposta.status).toBe(404);
  });

  it("renomear não confirma sucesso quando o disco falha", async () => {
    abrirChat.mockResolvedValue({
      ok: true,
      userId: "ana",
      chat: {
        id: "c1", title: "Antigo", tituloManual: false,
        createdAt: "2026-10-18T12:00:00.000Z", updatedAt: "2026-10-18T12:00:00.000Z",
        memory: {}, mindMap: [], messages: [], provas: [], cartoes: [], desenhos: {},
      },
      diario: { gravar: () => true, confirmarEdicao: async () => { throw new Error("disco"); } },
    });
    const resposta = await PATCH(new Request("http://localhost/api/chats/c1", {
      method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: "Novo" }),
    }), { params: Promise.resolve({ id: "c1" }) });
    expect(resposta.status).toBe(503);
  });

  it("renomear recusa JSON excessivo antes de alterar o chat", async () => {
    const estado = {
      id: "c1", title: "Antigo", tituloManual: false,
      createdAt: "2026-10-18T12:00:00.000Z", updatedAt: "2026-10-18T12:00:00.000Z",
      memory: {}, mindMap: [], messages: [], provas: [], cartoes: [], desenhos: {},
    };
    abrirChat.mockResolvedValue({
      ok: true, userId: "ana", chat: estado,
      diario: { confirmarEdicao: async () => true },
    });
    const resposta = await PATCH(new Request("http://localhost/api/chats/c1", {
      method: "PATCH", headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Novo", padding: "x".repeat(3 * 1024 * 1024) }),
    }), { params: Promise.resolve({ id: "c1" }) });
    expect(resposta.status).toBe(400);
    expect(estado.title).toBe("Antigo");
  });
});

describe("imagens do chat apagado", () => {
  const ID = "11111111-2222-4333-8444-555555555555";
  beforeEach(() => {
    apagarConfirmado.mockReset();
    apagarImagens.mockClear();
    usuarioId.mockResolvedValue("ana");
    abrirChat.mockResolvedValue({
      ok: true, userId: "ana", diario: { apagarConfirmado },
      chat: { id: "c1", messages: [{ id: "m1", role: "aluno", text: "", imagem: { id: ID, descricao: "" } }, { id: "m2", role: "tutor", text: "ok" }] },
    });
  });

  it("apaga as imagens depois que a exclusão foi gravada", async () => {
    apagarConfirmado.mockResolvedValue(true);
    const resposta = await DELETE(new Request("http://localhost/api/chats/c1", { method: "DELETE" }), { params: Promise.resolve({ id: "c1" }) });
    expect(resposta.status).toBe(204);
    expect(apagarImagens).toHaveBeenCalledWith("ana", [ID]);
  });

  it("exclusão que falha mantém as imagens", async () => {
    apagarConfirmado.mockRejectedValue(new Error("disco"));
    const resposta = await DELETE(new Request("http://localhost/api/chats/c1", { method: "DELETE" }), { params: Promise.resolve({ id: "c1" }) });
    expect(resposta.status).toBe(503);
    expect(apagarImagens).not.toHaveBeenCalled();
  });
});
