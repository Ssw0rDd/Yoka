import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(async (): Promise<{ user: { id: string } } | null> => ({ user: { id: "ana" } })),
  abrirCheckout: vi.fn(async () => ({ id: "chk_1", url: "https://zpaysolution.com/api/checkout/chk_1" })),
  pessoaDe: vi.fn(() => ({ nome: "Ana" })),
  pessoaExistente: vi.fn<() => { nome: string } | null>(() => ({ nome: "Ana" })),
  checkoutAberto: vi.fn<() => { id: string; valorCentavos: number; chave?: string; url?: string } | null>(() => null),
  guardarCheckoutConfirmado: vi.fn(async () => {}),
  checkoutJaPago: vi.fn(() => false),
  garantirGravado: vi.fn(async () => {}),
  freioManutencao: vi.fn(async (): Promise<Response | null> => null),
}));

vi.mock("@/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/api/bloqueio", () => ({ freioBloqueio: async () => null }));
vi.mock("@/lib/api/manutencao", () => ({ freioManutencao: mocks.freioManutencao }));
vi.mock("@/lib/limite", () => ({ permitir: () => true }));
vi.mock("@/lib/diario/arquivo", () => ({
  diarioAtual: async () => ({
    pessoaDe: mocks.pessoaDe,
    pessoaExistente: mocks.pessoaExistente,
    precoCobrado: () => 1900,
    checkoutAberto: mocks.checkoutAberto,
    jaPediu: () => false,
    guardarCheckoutConfirmado: mocks.guardarCheckoutConfirmado,
    checkoutJaPago: mocks.checkoutJaPago,
    garantirGravado: mocks.garantirGravado,
  }),
}));
vi.mock("@/lib/planos/zpay", () => ({
  planoPago: (id: string) => id === "estudo" ? { id, nome: "Estudo", precoCentavos: 1900 } : null,
  chaveDoDia: () => "ana:estudo:1",
  abrirCheckout: mocks.abrirCheckout,
}));

import { POST } from "./route";
import { operacaoDoPainel } from "@/lib/diario/operacao-usuario";

function pedido() {
  return new Request("http://localhost/api/planos/checkout", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ plano: "estudo" }),
  });
}

describe("checkout", () => {
  beforeEach(() => {
    mocks.abrirCheckout.mockClear();
    mocks.auth.mockReset();
    mocks.auth.mockResolvedValue({ user: { id: "ana" } });
    mocks.guardarCheckoutConfirmado.mockReset();
    mocks.guardarCheckoutConfirmado.mockResolvedValue(undefined);
    mocks.checkoutJaPago.mockReset().mockReturnValue(false);
    mocks.checkoutAberto.mockReset();
    mocks.checkoutAberto.mockReturnValue(null);
    mocks.pessoaDe.mockClear();
    mocks.pessoaExistente.mockReset();
    mocks.pessoaExistente.mockReturnValue({ nome: "Ana" });
    mocks.garantirGravado.mockReset();
    mocks.garantirGravado.mockResolvedValue(undefined);
    mocks.freioManutencao.mockReset().mockResolvedValue(null);
  });

  it("não pede cobrança enquanto há manutenção", async () => {
    mocks.freioManutencao.mockResolvedValueOnce(Response.json({ error: { code: "MANUTENCAO", message: "Em manutenção." } }, { status: 503 }));
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(503);
    expect((await resposta.json()).error.code).toBe("MANUTENCAO");
    expect(mocks.abrirCheckout).not.toHaveBeenCalled();
  });

  it("não guarda nem devolve link se a manutenção começa durante a chamada à ZPay", async () => {
    let ativa = false;
    mocks.freioManutencao.mockImplementation(async () => ativa
      ? Response.json({ error: { code: "MANUTENCAO", message: "Em manutenção." } }, { status: 503 })
      : null);
    mocks.abrirCheckout.mockImplementationOnce(async () => {
      ativa = true;
      return { id: "chk_1", url: "https://zpaysolution.com/api/checkout/chk_1" };
    });
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(503);
    expect((await resposta.json()).error.code).toBe("MANUTENCAO");
    expect(mocks.guardarCheckoutConfirmado).not.toHaveBeenCalled();
  });

  it("não devolve link de checkout antigo se a manutenção liga durante a fila", async () => {
    mocks.checkoutAberto.mockReturnValue({ id: "chk_1", valorCentavos: 1900, url: "https://zpaysolution.com/checkout/chk_1?token=abc" });
    mocks.freioManutencao
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(Response.json({ error: { code: "MANUTENCAO", message: "Em manutenção." } }, { status: 503 }));
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(503);
    expect((await resposta.json()).error.code).toBe("MANUTENCAO");
  });

  it("não grava checkout enquanto outro lançamento do caderno está pendente", async () => {
    let entrou!: () => void;
    let liberar!: () => void;
    const iniciou = new Promise<void>((resolver) => { entrou = resolver; });
    const esperando = new Promise<void>((resolver) => { liberar = resolver; });
    const painel = operacaoDoPainel(async () => { entrou(); await esperando; });
    await iniciou;

    const checkout = POST(pedido());
    await new Promise((resolver) => setTimeout(resolver, 0));
    const gravadosAntes = mocks.guardarCheckoutConfirmado.mock.calls.length;
    liberar();
    await painel;
    expect((await checkout).status).toBe(200);
    expect(gravadosAntes).toBe(0);
  });

  it("interrompe a leitura de um pedido grande demais", async () => {
    let primeira = true;
    const corpo = new ReadableStream<Uint8Array>({
      pull(controle) {
        if (primeira) {
          primeira = false;
          controle.enqueue(new Uint8Array(2_049));
        } else {
          throw new Error("leitura além do limite");
        }
      },
    }, { highWaterMark: 0 });
    const req = new Request("http://localhost/api/planos/checkout", {
      method: "POST", body: corpo, duplex: "half",
    } as RequestInit & { duplex: "half" });
    const resposta = await POST(req);
    expect(resposta.status).toBe(413);
  });

  it("não devolve o link quando o checkout não foi guardado", async () => {
    mocks.guardarCheckoutConfirmado.mockRejectedValue(new Error("disco"));
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(503);
    expect((await resposta.json()).error.code).toBe("INTERNO");
  });

  it("não guarda checkout se a sessão foi revogada durante a chamada externa", async () => {
    mocks.auth.mockResolvedValueOnce({ user: { id: "ana" } }).mockResolvedValueOnce(null);
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(401);
    expect(mocks.guardarCheckoutConfirmado).not.toHaveBeenCalled();
  });

  it("não devolve link de uma cobrança já paga", async () => {
    mocks.checkoutJaPago.mockReturnValue(true);
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(409);
    expect(mocks.guardarCheckoutConfirmado).not.toHaveBeenCalled();
  });

  it("não devolve link de checkout aberto após revogação da sessão", async () => {
    mocks.checkoutAberto.mockReturnValue({ id: "chk_1", valorCentavos: 1900, url: "https://zpaysolution.com/checkout/chk_1?token=abc" });
    mocks.auth.mockResolvedValueOnce({ user: { id: "ana" } }).mockResolvedValueOnce(null);
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(401);
  });

  it("não devolve um checkout removido enquanto aguardava a fila", async () => {
    mocks.checkoutAberto
      .mockReturnValueOnce({ id: "chk_1", valorCentavos: 1900, url: "https://zpaysolution.com/checkout/chk_1?token=abc" })
      .mockReturnValueOnce(null);
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(409);
  });

  it("não recria pessoa ao ler o nome de uma conta já excluída", async () => {
    mocks.pessoaExistente.mockReturnValue(null);
    mocks.auth.mockResolvedValueOnce({ user: { id: "ana" } }).mockResolvedValueOnce(null);
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(401);
    expect(mocks.pessoaDe).not.toHaveBeenCalled();
  });

  it("devolve o link original do checkout com token", async () => {
    mocks.checkoutAberto.mockReturnValue({ id: "chk_1", valorCentavos: 1900, url: "https://zpaysolution.com/checkout/chk_1?token=abc" });
    const resposta = await POST(pedido());
    await expect(resposta.json()).resolves.toEqual({ url: "https://zpaysolution.com/checkout/chk_1?token=abc" });
    expect(mocks.abrirCheckout).not.toHaveBeenCalled();
  });

  it("não abre outra cobrança enquanto um checkout antigo sem URL está ativo", async () => {
    mocks.checkoutAberto.mockReturnValue({ id: "chk_antigo", chave: "ana:estudo:antiga", valorCentavos: 1900 });
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(409);
    expect(mocks.abrirCheckout).not.toHaveBeenCalled();
  });
});
