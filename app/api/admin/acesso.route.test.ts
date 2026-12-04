import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => vi.fn());
const definirDesconto = vi.hoisted(() => vi.fn());
const definirAtividadeVisual = vi.hoisted(() => vi.fn());
const desfazer = vi.hoisted(() => vi.fn());
const garantirGravado = vi.hoisted(() => vi.fn());

vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/diario/arquivo", () => ({
  diarioAtual: vi.fn(async () => ({
    bloqueioDe: () => null,
    listarPessoas: () => [],
    listarPagamentos: () => [],
    listarAuditoria: () => [],
    anuncioAtual: () => null,
    visao: () => ({ pessoas: 0, porPlano: {}, perguntasHoje: 0, bloqueadas: 0, receitaCentavos: 0, pagos: 0, usoHoje: {} }),
    precos: () => [],
    mensagensEsperaAtuais: () => ({}),
    atividadeVisualAtual: () => ({ indicador: "barras", movimento: "padrao" }),
    manutencaoAtual: () => ({ ligada: false, texto: "", ate: null }),
    nomesDe: () => ({}),
    contarRegistros: () => ({ gateway: 2 }),
    definirManutencao: () => ({ ligada: true, texto: "pausa", ate: null }),
    definirAtividadeVisual,
    definirDesconto,
    publicarAnuncio: (texto: string) => (texto.trim() ? { id: "a1", texto, ate: "2026-10-18T18:00:00.000Z" } : null),
    apagarAnuncio: () => {},
    definirMensagensEspera: () => true,
    prepararReversaoPainel: () => desfazer,
    garantirGravado,
  })),
}));

import { GET } from "./route";
import { PUT } from "./descontos/route";
import { DELETE, PUT as publicar } from "./anuncio/route";
import { PUT as salvarFrases } from "./mensagens/route";
import { PUT as salvarAtividade } from "./atividade/route";

function desconto(percentual: number) {
  return new Request("http://localhost/api/admin/descontos", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ plano: "estudo", percentual, amount: 1 }),
  });
}

describe("painel administrativo", () => {
  beforeEach(() => {
    process.env.ADMIN_USER_IDS = "dona";
    process.env.ADMIN_EMAILS = "dona@yoka.dev";
    definirDesconto.mockReset();
    definirDesconto.mockReturnValue(null);
    definirAtividadeVisual.mockReset();
    definirAtividadeVisual.mockReturnValue(true);
    desfazer.mockReset();
    garantirGravado.mockReset();
    garantirGravado.mockResolvedValue(undefined);
  });

  afterEach(() => {
    delete process.env.ADMIN_USER_IDS;
    delete process.env.ADMIN_EMAILS;
  });

  it("sem sessão responde 404 e não mexe no preço", async () => {
    auth.mockResolvedValue(null);
    expect((await GET()).status).toBe(404);
    expect((await PUT(desconto(10))).status).toBe(404);
    expect(definirDesconto).not.toHaveBeenCalled();
  });

  it("o e-mail de admin com outro id responde 404", async () => {
    auth.mockResolvedValue({ user: { id: "intruso", email: "dona@yoka.dev" } });
    expect((await GET()).status).toBe(404);
    expect((await PUT(desconto(50))).status).toBe(404);
    expect(definirDesconto).not.toHaveBeenCalled();
  });

  it("o resumo do admin não manda a lista inteira de pessoas nem de registros", async () => {
    auth.mockResolvedValue({ user: { id: "dona", email: "dona@yoka.dev" } });
    const resposta = await GET();
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("cache-control")).toBe("private, no-store");
    const corpo = await resposta.json();
    expect(corpo).not.toHaveProperty("pessoas");
    expect(corpo).not.toHaveProperty("registros");
    expect(corpo).toMatchObject({ nomes: {}, registrosPorTipo: { gateway: 2 }, pagamentos: [], auditoria: [] });
  });

  it("o admin manda o percentual, não o valor que o navegador inventou", async () => {
    auth.mockResolvedValue({ user: { id: "dona", email: "dona@yoka.dev" } });
    const resposta = await PUT(desconto(10));
    expect(resposta.status).toBe(200);
    expect(definirDesconto).toHaveBeenCalledWith("estudo", 10, null, "dona");
    expect(garantirGravado).toHaveBeenCalledOnce();
    expect(desfazer).not.toHaveBeenCalled();
  });

  it("desfaz o desconto se o disco falha", async () => {
    auth.mockResolvedValue({ user: { id: "dona", email: "dona@yoka.dev" } });
    garantirGravado.mockRejectedValue(new Error("disco"));
    const resposta = await PUT(desconto(10));
    expect(resposta.status).toBe(503);
    expect(desfazer).toHaveBeenCalledOnce();
  });

  it("só publica o anúncio depois de gravar e desfaz se o disco falha", async () => {
    auth.mockResolvedValue({ user: { id: "dona", email: "dona@yoka.dev" } });
    const pedido = () =>
      new Request("http://localhost/api/admin/anuncio", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ texto: "Olá turma", horas: 2 }),
      });
    expect((await publicar(pedido())).status).toBe(200);
    expect(garantirGravado).toHaveBeenCalledOnce();
    garantirGravado.mockRejectedValue(new Error("disco"));
    expect((await publicar(pedido())).status).toBe(503);
    expect(desfazer).toHaveBeenCalledOnce();
    garantirGravado.mockResolvedValue(undefined);
    expect((await DELETE()).status).toBe(200);
    expect(garantirGravado).toHaveBeenCalledTimes(3);
  });

  it("desfaz a frase de espera se o disco falha", async () => {
    auth.mockResolvedValue({ user: { id: "dona", email: "dona@yoka.dev" } });
    garantirGravado.mockRejectedValue(new Error("disco"));
    const pedido = new Request("http://localhost/api/admin/mensagens", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ fala: "Pensando na lição" }),
    });
    const resposta = await salvarFrases(pedido);
    expect(resposta.status).toBe(503);
    expect(desfazer).toHaveBeenCalledOnce();
  });

  it("só o admin altera a aparência de atividade", async () => {
    const pedido = () => new Request("http://localhost/api/admin/atividade", {
      method: "PUT", headers: { "content-type": "application/json" },
      body: JSON.stringify({ indicador: "pontos", movimento: "suave" }),
    });
    auth.mockResolvedValue(null);
    expect((await salvarAtividade(pedido())).status).toBe(404);
    expect(definirAtividadeVisual).not.toHaveBeenCalled();
    auth.mockResolvedValue({ user: { id: "dona", email: "dona@yoka.dev" } });
    expect((await salvarAtividade(pedido())).status).toBe(200);
    expect(definirAtividadeVisual).toHaveBeenCalledWith({ indicador: "pontos", movimento: "suave" }, "dona");
    expect(garantirGravado).toHaveBeenCalledOnce();
  });

  it("recusa aparência inválida e reverte falha de disco", async () => {
    auth.mockResolvedValue({ user: { id: "dona", email: "dona@yoka.dev" } });
    const pedido = () => new Request("http://localhost/api/admin/atividade", {
      method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ indicador: "barras", movimento: "sem" }),
    });
    definirAtividadeVisual.mockReturnValueOnce(false);
    expect((await salvarAtividade(pedido())).status).toBe(400);
    expect(garantirGravado).not.toHaveBeenCalled();
    garantirGravado.mockRejectedValue(new Error("disco"));
    expect((await salvarAtividade(pedido())).status).toBe(503);
    expect(desfazer).toHaveBeenCalledOnce();
  });
});
