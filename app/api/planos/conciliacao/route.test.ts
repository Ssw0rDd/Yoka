import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(async (): Promise<{ user: { id: string } } | null> => ({ user: { id: "ana" } })),
  checkoutDe: vi.fn((): { id: string; userId: string; valorCentavos: number } | null => ({ id: "chk_1", userId: "ana", valorCentavos: 1900 })),
  checkoutPagoDoUsuario: vi.fn(() => false),
  consultarCheckout: vi.fn(async () => ({ status: "paid", valorCentavos: 1900 })),
  promover: vi.fn(() => "promovido"),
  garantirGravado: vi.fn(async () => {}),
  confirmarPromocao: vi.fn(),
  reverterPromocao: vi.fn(),
  marcarCheckoutEncerradoConfirmado: vi.fn(async (): Promise<"marcado" | "repetido" | "ausente"> => "marcado"),
  freioManutencao: vi.fn(async (): Promise<Response | null> => null),
}));

vi.mock("@/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/api/bloqueio", () => ({ freioBloqueio: async () => null }));
vi.mock("@/lib/api/manutencao", () => ({ freioManutencao: mocks.freioManutencao }));
vi.mock("@/lib/limite", () => ({ permitir: () => true }));
vi.mock("@/lib/diario/arquivo", () => ({ diarioAtual: async () => ({
  checkoutDe: mocks.checkoutDe,
  checkoutPagoDoUsuario: mocks.checkoutPagoDoUsuario,
  promover: mocks.promover,
  garantirGravado: mocks.garantirGravado,
  confirmarPromocao: mocks.confirmarPromocao,
  reverterPromocao: mocks.reverterPromocao,
  marcarCheckoutEncerradoConfirmado: mocks.marcarCheckoutEncerradoConfirmado,
}) }));
vi.mock("@/lib/planos/zpay", () => ({ consultarCheckout: mocks.consultarCheckout }));

import { POST } from "./route";
import { operacaoDoPainel } from "@/lib/diario/operacao-usuario";

function pedido(checkoutId = "chk_1") {
  return new Request("http://localhost/api/planos/conciliacao", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ checkoutId }),
  });
}

describe("conciliação de checkout", () => {
  beforeEach(() => {
    mocks.auth.mockReset().mockResolvedValue({ user: { id: "ana" } });
    mocks.checkoutDe.mockReset().mockReturnValue({ id: "chk_1", userId: "ana", valorCentavos: 1900 });
    mocks.checkoutPagoDoUsuario.mockReset().mockReturnValue(false);
    mocks.consultarCheckout.mockReset().mockResolvedValue({ status: "paid", valorCentavos: 1900 });
    mocks.promover.mockReset().mockReturnValue("promovido");
    mocks.garantirGravado.mockReset().mockResolvedValue(undefined);
    mocks.confirmarPromocao.mockClear();
    mocks.reverterPromocao.mockClear();
    mocks.marcarCheckoutEncerradoConfirmado.mockReset().mockResolvedValue("marcado");
    mocks.freioManutencao.mockReset().mockResolvedValue(null);
  });

  it("não consulta a ZPay enquanto há manutenção", async () => {
    mocks.freioManutencao.mockResolvedValueOnce(Response.json({ error: { code: "MANUTENCAO", message: "Em manutenção." } }, { status: 503 }));
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(503);
    expect((await resposta.json()).error.code).toBe("MANUTENCAO");
    expect(mocks.consultarCheckout).not.toHaveBeenCalled();
  });

  it("não promove se manutenção começa durante a consulta externa", async () => {
    let ativa = false;
    mocks.freioManutencao.mockImplementation(async () => ativa
      ? Response.json({ error: { code: "MANUTENCAO", message: "Em manutenção." } }, { status: 503 })
      : null);
    mocks.consultarCheckout.mockImplementationOnce(async () => {
      ativa = true;
      return { status: "paid", valorCentavos: 1900 };
    });
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(503);
    expect((await resposta.json()).error.code).toBe("MANUTENCAO");
    expect(mocks.promover).not.toHaveBeenCalled();
  });

  it("recupera um pagamento confirmado para um checkout da própria conta", async () => {
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(200);
    await expect(resposta.json()).resolves.toEqual({ status: "paid" });
    expect(mocks.promover).toHaveBeenCalledWith(["chk_1"], "consulta.checkout.paid:chk_1", 1900);
  });

  it("confirma novamente um checkout já pago sem consultar nem promover de novo", async () => {
    mocks.checkoutDe.mockReturnValue(null);
    mocks.checkoutPagoDoUsuario.mockReturnValue(true);
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(200);
    await expect(resposta.json()).resolves.toEqual({ status: "paid" });
    expect(mocks.checkoutPagoDoUsuario).toHaveBeenCalledWith("chk_1", "ana");
    expect(mocks.consultarCheckout).not.toHaveBeenCalled();
    expect(mocks.promover).not.toHaveBeenCalled();
  });

  it.each(["paid", "pending", "expired"] as const)("confirma pagamento recebido por webhook enquanto a consulta devolvia %s", async (status) => {
    mocks.consultarCheckout.mockImplementationOnce(async () => {
      mocks.checkoutDe.mockReturnValue(null);
      mocks.checkoutPagoDoUsuario.mockReturnValue(true);
      return { status, valorCentavos: 1900 };
    });
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(200);
    await expect(resposta.json()).resolves.toEqual({ status: "paid" });
    expect(mocks.promover).not.toHaveBeenCalled();
    expect(mocks.marcarCheckoutEncerradoConfirmado).not.toHaveBeenCalled();
  });

  it("espera a gravação do webhook antes de confirmar um pagamento em memória", async () => {
    let liberar!: () => void;
    let iniciou!: () => void;
    const inicio = new Promise<void>((resolver) => { iniciou = resolver; });
    const espera = new Promise<void>((resolver) => { liberar = resolver; });
    const webhook = operacaoDoPainel(async () => {
      mocks.checkoutDe.mockReturnValue(null);
      mocks.checkoutPagoDoUsuario.mockReturnValue(true);
      iniciou();
      await espera;
      mocks.checkoutPagoDoUsuario.mockReturnValue(false);
    });
    await inicio;
    const consulta = POST(pedido());
    await new Promise((resolver) => setTimeout(resolver, 0));
    expect(mocks.checkoutPagoDoUsuario).not.toHaveBeenCalled();
    liberar();
    await webhook;
    expect((await consulta).status).toBe(404);
  });

  it("recusa confirmar pagamento existente após revogação da sessão", async () => {
    mocks.checkoutDe.mockReturnValue(null);
    mocks.checkoutPagoDoUsuario.mockReturnValue(true);
    mocks.auth.mockResolvedValueOnce({ user: { id: "ana" } }).mockResolvedValueOnce(null);
    expect((await POST(pedido())).status).toBe(401);
    expect(mocks.checkoutPagoDoUsuario).not.toHaveBeenCalled();
  });

  it("não consulta na provedora o checkout de outra conta", async () => {
    mocks.checkoutDe.mockReturnValue({ id: "chk_1", userId: "bia", valorCentavos: 1900 });
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(404);
    expect(mocks.consultarCheckout).not.toHaveBeenCalled();
  });

  it("não promove valor divergente da cobrança original", async () => {
    mocks.consultarCheckout.mockResolvedValue({ status: "paid", valorCentavos: 100 });
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(409);
    expect(mocks.promover).not.toHaveBeenCalled();
  });

  it("não promove checkout se a sessão foi revogada durante a consulta", async () => {
    mocks.auth.mockResolvedValueOnce({ user: { id: "ana" } }).mockResolvedValueOnce(null);
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(401);
    expect(mocks.promover).not.toHaveBeenCalled();
  });

  it("não promove checkout removido enquanto a provedora respondia", async () => {
    mocks.checkoutDe.mockReturnValueOnce({ id: "chk_1", userId: "ana", valorCentavos: 1900 }).mockReturnValueOnce(null);
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(409);
    expect(mocks.promover).not.toHaveBeenCalled();
  });

  it("reverte a promoção se ela não puder ser gravada", async () => {
    mocks.garantirGravado.mockRejectedValueOnce(new Error("disco"));
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(503);
    expect(mocks.reverterPromocao).toHaveBeenCalledOnce();
  });

  it("devolve pending sem fechar ou promover o checkout", async () => {
    const status = "pending";
    mocks.consultarCheckout.mockResolvedValue({ status, valorCentavos: 1900 });
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(200);
    await expect(resposta.json()).resolves.toEqual({ status });
    expect(mocks.promover).not.toHaveBeenCalled();
    expect(mocks.marcarCheckoutEncerradoConfirmado).not.toHaveBeenCalled();
  });

  it.each(["expired", "failed"] as const)("grava %s e libera um novo checkout", async (status) => {
    mocks.consultarCheckout.mockResolvedValue({ status, valorCentavos: 1900 });
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(200);
    await expect(resposta.json()).resolves.toEqual({ status });
    expect(mocks.marcarCheckoutEncerradoConfirmado).toHaveBeenCalledWith("chk_1", "ana", status);
    expect(mocks.promover).not.toHaveBeenCalled();
  });

  it("não grava terminal com valor divergente", async () => {
    mocks.consultarCheckout.mockResolvedValue({ status: "failed", valorCentavos: 100 });
    expect((await POST(pedido())).status).toBe(409);
    expect(mocks.marcarCheckoutEncerradoConfirmado).not.toHaveBeenCalled();
  });

  it("não grava terminal se a sessão foi revogada durante a consulta", async () => {
    mocks.consultarCheckout.mockResolvedValue({ status: "expired", valorCentavos: null });
    mocks.auth.mockResolvedValueOnce({ user: { id: "ana" } }).mockResolvedValueOnce(null);
    expect((await POST(pedido())).status).toBe(401);
    expect(mocks.marcarCheckoutEncerradoConfirmado).not.toHaveBeenCalled();
  });

  it("não grava terminal se o checkout foi removido durante a consulta", async () => {
    mocks.consultarCheckout.mockResolvedValue({ status: "expired", valorCentavos: null });
    mocks.checkoutDe.mockReturnValueOnce({ id: "chk_1", userId: "ana", valorCentavos: 1900 }).mockReturnValueOnce(null);
    expect((await POST(pedido())).status).toBe(409);
    expect(mocks.marcarCheckoutEncerradoConfirmado).not.toHaveBeenCalled();
  });

  it("aceita expiração autenticada mesmo se a provedora omitir o valor", async () => {
    mocks.consultarCheckout.mockResolvedValue({ status: "expired", valorCentavos: null });
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(200);
    expect(mocks.marcarCheckoutEncerradoConfirmado).toHaveBeenCalledWith("chk_1", "ana", "expired");
  });

  it("mantém o checkout aberto quando a gravação do terminal falha", async () => {
    mocks.consultarCheckout.mockResolvedValue({ status: "expired", valorCentavos: null });
    mocks.marcarCheckoutEncerradoConfirmado.mockRejectedValueOnce(new Error("disco"));
    expect((await POST(pedido())).status).toBe(503);
  });

  it("não consulta quando não há sessão", async () => {
    mocks.auth.mockResolvedValueOnce(null);
    expect((await POST(pedido())).status).toBe(401);
    expect(mocks.consultarCheckout).not.toHaveBeenCalled();
  });

  it("recusa identificador inválido antes da consulta", async () => {
    expect((await POST(pedido("../outro"))).status).toBe(400);
    expect(mocks.consultarCheckout).not.toHaveBeenCalled();
  });

  it("interrompe um pedido grande antes de interpretar o JSON", async () => {
    let primeira = true;
    const corpo = new ReadableStream<Uint8Array>({
      pull(controle) {
        if (primeira) {
          primeira = false;
          controle.enqueue(new Uint8Array(1_025));
        } else {
          throw new Error("leitura além do limite");
        }
      },
    }, { highWaterMark: 0 });
    const req = new Request("http://localhost/api/planos/conciliacao", {
      method: "POST", body: corpo, duplex: "half",
    } as RequestInit & { duplex: "half" });
    expect((await POST(req)).status).toBe(413);
    expect(mocks.consultarCheckout).not.toHaveBeenCalled();
  });
});
