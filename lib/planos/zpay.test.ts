import { afterEach, describe, expect, it, vi } from "vitest";
import { abrirCheckout, consultarCheckout, planoPago } from "./zpay";

describe("consulta autenticada de checkout", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.ZPAY_CLIENT_ID;
    delete process.env.ZPAY_CLIENT_SECRET;
  });

  it("reconhece pagamento somente com status pago e valor válido", async () => {
    process.env.ZPAY_CLIENT_ID = "id-teste";
    process.env.ZPAY_CLIENT_SECRET = "segredo-teste";
    const fetcher = vi.fn(async () => Response.json({ status: "paid", amount: 19 }));
    vi.stubGlobal("fetch", fetcher);

    await expect(consultarCheckout("chk_1")).resolves.toEqual({ status: "paid", valorCentavos: 1900 });
    expect(fetcher.mock.calls[0]?.[0]).toBe("https://zpaysolution.com/api/v1/checkouts/chk_1");
    expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ headers: { "client-id": "id-teste", "client-secret": "segredo-teste" } });
  });

  it("recusa valor ausente, status inesperado e resposta excessiva", async () => {
    process.env.ZPAY_CLIENT_ID = "id-teste";
    process.env.ZPAY_CLIENT_SECRET = "segredo-teste";
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ status: "paid" }))
      .mockResolvedValueOnce(Response.json({ status: "approved", amount: 19 }))
      .mockResolvedValueOnce(Response.json({ status: "paid", amount: 19, extra: "x".repeat(20_000) }));
    vi.stubGlobal("fetch", fetcher);

    await expect(consultarCheckout("chk_1")).rejects.toThrow("valor inesperado");
    await expect(consultarCheckout("chk_1")).rejects.toThrow("status inesperado");
    await expect(consultarCheckout("chk_1")).rejects.toThrow("grande demais");
  });

  it("não envia identificador inválido à provedora", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    await expect(consultarCheckout("../outro")).rejects.toThrow("Checkout inválido");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("abre checkout com título e link devolvido pela provedora", async () => {
    process.env.ZPAY_CLIENT_ID = "id-teste";
    process.env.ZPAY_CLIENT_SECRET = "segredo-teste";
    const fetcher = vi.fn(async () => Response.json({
      checkoutId: "chk_1", checkoutUrl: "https://zpaysolution.com/checkout/chk_1",
    }));
    vi.stubGlobal("fetch", fetcher);
    const plano = planoPago("estudo");
    if (!plano) throw new Error("Plano de teste ausente");

    await expect(abrirCheckout(plano, "chave-1", "Ana", 1900)).resolves.toEqual({ id: "chk_1", url: "https://zpaysolution.com/checkout/chk_1" });
    expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))).toMatchObject({ amount: 19, name: "Yoka Estudo", description: "Yoka Estudo", payerName: "Ana" });
  });

  it("recusa checkout sem link autenticado na resposta", async () => {
    process.env.ZPAY_CLIENT_ID = "id-teste";
    process.env.ZPAY_CLIENT_SECRET = "segredo-teste";
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ checkoutId: "chk_1" })));
    const plano = planoPago("estudo");
    if (!plano) throw new Error("Plano de teste ausente");
    await expect(abrirCheckout(plano, "chave-1", "Ana", 1900)).rejects.toThrow("endereço inesperado");
  });
});
