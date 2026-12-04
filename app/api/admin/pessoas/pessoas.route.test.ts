import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => vi.fn());
const desfazer = vi.hoisted(() => vi.fn());
const garantirGravado = vi.hoisted(() => vi.fn());
const bloquear = vi.hoisted(() => vi.fn());
const pessoa = vi.hoisted(() => ({ existe: true }));

vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/diario/arquivo", () => ({
  diarioAtual: vi.fn(async () => ({
    bloqueioDe: () => null,
    pessoaExistente: () => pessoa.existe ? { id: "ana" } : null,
    planoDe: () => ({ id: "estudo" }),
    prepararReversao: () => desfazer,
    garantirGravado,
    bloquear,
    definirPlano: vi.fn(),
    zerarCota: vi.fn(),
    estender: () => null,
    listarPessoas: () => [],
  })),
}));

import { PATCH } from "./[id]/route";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";

function pedido(corpo: unknown) {
  return new Request("http://localhost/api/admin/pessoas/ana", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });
}

const contexto = { params: Promise.resolve({ id: "ana" }) };

describe("alteração de pessoa", () => {
  beforeEach(() => {
    process.env.ADMIN_USER_IDS = "dona";
    process.env.ADMIN_EMAILS = "dona@yoka.dev";
    auth.mockResolvedValue({ user: { id: "dona", email: "dona@yoka.dev" } });
    desfazer.mockReset();
    bloquear.mockReset();
    pessoa.existe = true;
    garantirGravado.mockReset();
    garantirGravado.mockResolvedValue(undefined);
  });

  afterEach(() => {
    delete process.env.ADMIN_USER_IDS;
    delete process.env.ADMIN_EMAILS;
  });

  it("só confirma a pausa depois de gravar", async () => {
    const resposta = await PATCH(pedido({ bloqueada: true, motivo: "Fora", horas: 2 }), contexto);
    expect(resposta.status).toBe(200);
    expect(bloquear).toHaveBeenCalled();
    expect(garantirGravado).toHaveBeenCalledOnce();
    expect(desfazer).not.toHaveBeenCalled();
  });

  it("desfaz a pausa se o disco falha", async () => {
    garantirGravado.mockRejectedValue(new Error("disco"));
    const resposta = await PATCH(pedido({ bloqueada: true, motivo: "Fora", horas: 2 }), contexto);
    expect(resposta.status).toBe(503);
    expect(desfazer).toHaveBeenCalledOnce();
  });

  it("não recria dados de uma pessoa excluída enquanto a edição aguardava", async () => {
    let entrou!: () => void;
    let liberar!: () => void;
    const iniciou = new Promise<void>((resolver) => { entrou = resolver; });
    const esperando = new Promise<void>((resolver) => { liberar = resolver; });
    const exclusao = operacaoDoUsuario("ana", async () => {
      entrou();
      await esperando;
      pessoa.existe = false;
    });
    await iniciou;
    const alteracao = PATCH(pedido({ bloqueada: true }), contexto);
    await new Promise((resolver) => setTimeout(resolver, 0));
    liberar();
    await exclusao;

    expect((await alteracao).status).toBe(404);
    expect(bloquear).not.toHaveBeenCalled();
  });
});
