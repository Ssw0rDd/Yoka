import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

const promover = vi.hoisted(() => vi.fn());
const garantirGravado = vi.hoisted(() => vi.fn(async () => {}));
const reverterPromocao = vi.hoisted(() => vi.fn());
const confirmarPromocao = vi.hoisted(() => vi.fn());
const confirmarValor = vi.hoisted(() => vi.fn());
const reverterValor = vi.hoisted(() => vi.fn());
const registrarLog = vi.hoisted(() => vi.fn());

vi.mock("@/lib/diario/arquivo", () => ({
  diarioAtual: vi.fn(async () => ({ promover, garantirGravado, reverterPromocao, confirmarPromocao, confirmarValor, reverterValor, registrarLog })),
}));

import { POST } from "./route";
import { operacaoDoPainel } from "@/lib/diario/operacao-usuario";
import { esquecerLimite } from "@/lib/limite";

const CORPO = JSON.stringify({
  event: "payment.paid",
  data: { id: "pay_1", status: "paid", amount: 19, idempotencyKey: "ana:estudo:1" },
});

function pedido(assinatura: string, carimbo = String(Math.floor(Date.now() / 1000))) {
  return new Request("http://localhost/api/zpay/webhook", {
    method: "POST",
    body: CORPO,
    headers: { "x-zpay-timestamp": carimbo, "x-zpay-signature": assinatura },
  });
}

describe("webhook da ZPay", () => {
  afterEach(() => {
    delete process.env.ZPAY_WEBHOOK_SECRET;
    promover.mockReset();
    garantirGravado.mockReset();
    garantirGravado.mockResolvedValue(undefined);
    reverterPromocao.mockReset();
    confirmarPromocao.mockReset();
    confirmarValor.mockReset();
    reverterValor.mockReset();
    registrarLog.mockReset();
    esquecerLimite("webhook-recusado");
  });

  it("sem segredo não promove ninguém", async () => {
    delete process.env.ZPAY_WEBHOOK_SECRET;
    const resposta = await POST(pedido("ab".repeat(32)));
    expect(resposta.status).toBe(503);
    expect(promover).not.toHaveBeenCalled();
  });

  it("interrompe a leitura quando o corpo passa do limite", async () => {
    process.env.ZPAY_WEBHOOK_SECRET = "segredo";
    let primeira = true;
    const corpo = new ReadableStream<Uint8Array>({
      pull(controle) {
        if (primeira) {
          primeira = false;
          controle.enqueue(new Uint8Array(65_537));
        } else {
          throw new Error("leitura além do limite");
        }
      },
    }, { highWaterMark: 0 });
    const req = new Request("http://localhost/api/zpay/webhook", {
      method: "POST", body: corpo, duplex: "half",
    } as RequestInit & { duplex: "half" });
    const resposta = await POST(req);
    expect(resposta.status).toBe(413);
  });

  it("assinatura trocada não promove ninguém", async () => {
    process.env.ZPAY_WEBHOOK_SECRET = "segredo";
    const resposta = await POST(pedido("ab".repeat(32)));
    expect(resposta.status).toBe(401);
    expect(promover).not.toHaveBeenCalled();
    expect(registrarLog).toHaveBeenCalledWith("webhook-recusado", "assinatura");
    expect(garantirGravado).toHaveBeenCalledOnce();
  });

  it("mantém a recusa mesmo quando o log não pode ser gravado", async () => {
    process.env.ZPAY_WEBHOOK_SECRET = "segredo";
    garantirGravado.mockRejectedValue(new Error("disco"));
    const resposta = await POST(pedido("ab".repeat(32)));
    expect(resposta.status).toBe(401);
    expect(promover).not.toHaveBeenCalled();
  });

  it("pagamento assinado promove só o valor do evento", async () => {
    process.env.ZPAY_WEBHOOK_SECRET = "segredo";
    const carimbo = String(Math.floor(Date.now() / 1000));
    const assinatura = createHmac("sha256", "segredo").update(`${carimbo}.${CORPO}`).digest("hex");
    const resposta = await POST(pedido(assinatura, carimbo));
    expect(resposta.status).toBe(200);
    expect(promover).toHaveBeenCalledWith(["ana:estudo:1", "pay_1"], "payment.paid:pay_1", 1900);
    expect(garantirGravado).not.toHaveBeenCalled();
  });

  it("valor trocado só responde ok depois de gravar a recusa", async () => {
    process.env.ZPAY_WEBHOOK_SECRET = "segredo";
    promover.mockReturnValue("valor");
    const carimbo = String(Math.floor(Date.now() / 1000));
    const assinatura = createHmac("sha256", "segredo").update(`${carimbo}.${CORPO}`).digest("hex");
    const resposta = await POST(pedido(assinatura, carimbo));
    expect(resposta.status).toBe(200);
    expect(garantirGravado).toHaveBeenCalledOnce();
    expect(confirmarValor).toHaveBeenCalledOnce();
    expect(reverterValor).not.toHaveBeenCalled();
    expect(confirmarPromocao).not.toHaveBeenCalled();
  });

  it("se a recusa do valor não entra no disco, pede nova tentativa", async () => {
    process.env.ZPAY_WEBHOOK_SECRET = "segredo";
    promover.mockReturnValue("valor");
    garantirGravado.mockRejectedValue(new Error("disco"));
    const carimbo = String(Math.floor(Date.now() / 1000));
    const assinatura = createHmac("sha256", "segredo").update(`${carimbo}.${CORPO}`).digest("hex");
    const resposta = await POST(pedido(assinatura, carimbo));
    expect(resposta.status).toBe(503);
    expect(reverterValor).toHaveBeenCalledOnce();
    expect(confirmarValor).not.toHaveBeenCalled();
    expect(confirmarPromocao).not.toHaveBeenCalled();
  });

  it("evento sem checkout pede nova tentativa", async () => {
    process.env.ZPAY_WEBHOOK_SECRET = "segredo";
    promover.mockReturnValue("ausente");
    const carimbo = String(Math.floor(Date.now() / 1000));
    const assinatura = createHmac("sha256", "segredo").update(`${carimbo}.${CORPO}`).digest("hex");
    const resposta = await POST(pedido(assinatura, carimbo));
    expect(resposta.status).toBe(503);
    expect(garantirGravado).not.toHaveBeenCalled();
  });

  it("só responde ok depois que o plano foi gravado", async () => {
    process.env.ZPAY_WEBHOOK_SECRET = "segredo";
    promover.mockReturnValue("promovido");
    const carimbo = String(Math.floor(Date.now() / 1000));
    const assinatura = createHmac("sha256", "segredo").update(`${carimbo}.${CORPO}`).digest("hex");
    const resposta = await POST(pedido(assinatura, carimbo));
    expect(resposta.status).toBe(200);
    expect(garantirGravado).toHaveBeenCalledOnce();
    expect(confirmarPromocao).toHaveBeenCalledOnce();
    expect(reverterPromocao).not.toHaveBeenCalled();
  });

  it("se a gravação falha, desfaz o plano e pede nova tentativa", async () => {
    process.env.ZPAY_WEBHOOK_SECRET = "segredo";
    promover.mockReturnValue("promovido");
    garantirGravado.mockRejectedValue(new Error("disco"));
    const carimbo = String(Math.floor(Date.now() / 1000));
    const assinatura = createHmac("sha256", "segredo").update(`${carimbo}.${CORPO}`).digest("hex");
    const resposta = await POST(pedido(assinatura, carimbo));
    expect(resposta.status).toBe(503);
    expect(reverterPromocao).toHaveBeenCalledOnce();
    expect(confirmarPromocao).not.toHaveBeenCalled();
  });

  it("espera uma alteração administrativa antes de promover o pagamento", async () => {
    process.env.ZPAY_WEBHOOK_SECRET = "segredo";
    promover.mockReturnValue("promovido");
    let entrou!: () => void;
    let liberar!: () => void;
    const iniciou = new Promise<void>((resolver) => { entrou = resolver; });
    const esperando = new Promise<void>((resolver) => { liberar = resolver; });
    const painel = operacaoDoPainel(async () => { entrou(); await esperando; });
    await iniciou;

    const carimbo = String(Math.floor(Date.now() / 1000));
    const assinatura = createHmac("sha256", "segredo").update(`${carimbo}.${CORPO}`).digest("hex");
    const webhook = POST(pedido(assinatura, carimbo));
    await new Promise((resolver) => setTimeout(resolver, 0));
    const promocoesAntesDaGravacao = promover.mock.calls.length;
    liberar();
    await painel;
    expect((await webhook).status).toBe(200);
    expect(promocoesAntesDaGravacao).toBe(0);
  });

  it("falha de um pagamento não confirma a promoção de outro sem gravação", async () => {
    process.env.ZPAY_WEBHOOK_SECRET = "segredo";
    let eventos: string[] = [];
    let desfazer: (() => void) | null = null;
    promover.mockImplementation((_pistas: string[], eventoId: string) => {
      const anteriores = [...eventos];
      eventos.push(eventoId);
      desfazer = () => { eventos = anteriores; };
      return "promovido";
    });
    confirmarPromocao.mockImplementation(() => { desfazer = null; });
    reverterPromocao.mockImplementation(() => { desfazer?.(); desfazer = null; });
    let iniciou!: () => void;
    let falhar!: (erro: Error) => void;
    const primeiraIniciada = new Promise<void>((resolver) => { iniciou = resolver; });
    garantirGravado.mockImplementationOnce(() => {
      iniciou();
      return new Promise<void>((_resolver, rejeitar) => { falhar = rejeitar; });
    }).mockResolvedValue(undefined);

    const carimbo = String(Math.floor(Date.now() / 1000));
    const assinada = (corpo: string) => new Request("http://localhost/api/zpay/webhook", {
      method: "POST", body: corpo,
      headers: {
        "x-zpay-timestamp": carimbo,
        "x-zpay-signature": createHmac("sha256", "segredo").update(`${carimbo}.${corpo}`).digest("hex"),
      },
    });
    const primeira = POST(assinada(CORPO));
    await primeiraIniciada;
    const segunda = POST(assinada(CORPO.replace("pay_1", "pay_2")));
    await new Promise((resolver) => setTimeout(resolver, 0));
    falhar(new Error("disco"));

    expect((await primeira).status).toBe(503);
    expect((await segunda).status).toBe(200);
    expect(eventos).toEqual(["payment.paid:pay_2"]);
  });
});
