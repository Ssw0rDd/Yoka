import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  diario: null as unknown,
  auth: vi.fn(async () => ({ user: { id: "ana", name: "Ana" } })),
  abrirCheckout: vi.fn(async () => ({ id: "chk_1", url: "https://zpaysolution.com/checkout/chk_1" })),
  consultarCheckout: vi.fn(async (): Promise<{ status: "paid" | "pending" | "expired" | "failed"; valorCentavos: number | null }> => ({
    status: "pending", valorCentavos: 1900,
  })),
}));

vi.mock("@/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/api/bloqueio", () => ({ freioBloqueio: async () => null }));
vi.mock("@/lib/limite", () => ({ permitir: () => true }));
vi.mock("@/lib/diario/arquivo", async (original) => {
  const real = await original<typeof import("@/lib/diario/arquivo")>();
  return { ...real, diarioAtual: async () => mocks.diario };
});
vi.mock("@/lib/planos/zpay", async (original) => {
  const real = await original<typeof import("@/lib/planos/zpay")>();
  return { ...real, abrirCheckout: mocks.abrirCheckout, consultarCheckout: mocks.consultarCheckout };
});

import { DiarioArquivo } from "@/lib/diario/arquivo";
import { POST as criarCheckout } from "./checkout/route";
import { POST as conciliarCheckout } from "./conciliacao/route";

function pedidoCheckout() {
  return new Request("http://localhost/api/planos/checkout", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ plano: "estudo" }),
  });
}

function pedidoConciliacao(checkoutId: string) {
  return new Request("http://localhost/api/planos/conciliacao", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ checkoutId }),
  });
}

describe("fluxo real de checkout terminal", () => {
  let pasta: string;
  let arquivo: string;

  beforeEach(async () => {
    vi.stubEnv("DATA_KEY", randomBytes(32).toString("base64"));
    pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-terminal-flow-"));
    arquivo = path.join(pasta, "diario.json");
    const diario = await DiarioArquivo.abrir(arquivo);
    diario.garantirPessoa({ id: "ana", email: "ana@exemplo.com", nome: "Ana" });
    await diario.garantirGravado();
    mocks.diario = diario;
    mocks.abrirCheckout.mockReset();
    mocks.abrirCheckout.mockImplementation(async () => {
      const id = `chk_${mocks.abrirCheckout.mock.calls.length}`;
      return { id, url: `https://zpaysolution.com/checkout/${id}` };
    });
    mocks.consultarCheckout.mockReset();
    mocks.consultarCheckout.mockResolvedValue({ status: "pending", valorCentavos: 1900 });
  });

  afterEach(async () => {
    mocks.diario = null;
    await rm(pasta, { recursive: true, force: true });
    vi.unstubAllEnvs();
  });

  it.each(["expired", "failed"] as const)("reutiliza pendente, persiste %s e libera outro checkout com chave nova", async (terminal) => {
    const diario = () => mocks.diario as DiarioArquivo;
    const primeiro = await criarCheckout(pedidoCheckout());
    expect(primeiro.status).toBe(200);
    expect(await primeiro.json()).toEqual({ url: "https://zpaysolution.com/checkout/chk_1" });
    expect(mocks.abrirCheckout).toHaveBeenCalledTimes(1);
    const chaveAntiga = mocks.abrirCheckout.mock.calls[0]?.[1];

    const repetido = await criarCheckout(pedidoCheckout());
    expect(repetido.status).toBe(200);
    expect(await repetido.json()).toEqual({ url: "https://zpaysolution.com/checkout/chk_1" });
    expect(mocks.abrirCheckout).toHaveBeenCalledTimes(1);

    const aindaPendente = await conciliarCheckout(pedidoConciliacao("chk_1"));
    expect(aindaPendente.status).toBe(200);
    expect(await aindaPendente.json()).toEqual({ status: "pending" });
    expect(diario().checkoutAberto("ana", "estudo")?.id).toBe("chk_1");

    mocks.consultarCheckout.mockResolvedValue({ status: terminal, valorCentavos: 1900 });
    const encerrado = await conciliarCheckout(pedidoConciliacao("chk_1"));
    expect(encerrado.status).toBe(200);
    expect(await encerrado.json()).toEqual({ status: terminal });
    expect(diario().checkoutDe("chk_1")?.situacao).toBe(terminal);
    expect(diario().checkoutAberto("ana", "estudo")).toBeNull();

    mocks.diario = await DiarioArquivo.abrir(arquivo);
    expect(diario().checkoutDe("chk_1")?.situacao).toBe(terminal);
    expect(diario().jaPediu("ana", "estudo")).toBe(true);

    const segundo = await criarCheckout(pedidoCheckout());
    expect(segundo.status).toBe(200);
    expect(await segundo.json()).toEqual({ url: "https://zpaysolution.com/checkout/chk_2" });
    expect(mocks.abrirCheckout).toHaveBeenCalledTimes(2);
    expect(mocks.abrirCheckout.mock.calls[1]?.[1]).not.toBe(chaveAntiga);
    expect(diario().checkoutDe("chk_1")?.situacao).toBe(terminal);

    mocks.consultarCheckout.mockResolvedValue({ status: "paid", valorCentavos: 1900 });
    const pagamentoTardio = await conciliarCheckout(pedidoConciliacao("chk_1"));
    expect(pagamentoTardio.status).toBe(200);
    expect(await pagamentoTardio.json()).toEqual({ status: "paid" });
    expect(diario().planoDe("ana").id).toBe("estudo");
    expect(diario().checkoutDe("chk_1")).toBeNull();
  });
});
