import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  diarioAtual: vi.fn(),
  adminAutorizado: vi.fn(() => false),
}));

vi.mock("@/lib/diario/arquivo", () => ({ diarioAtual: mocks.diarioAtual }));
vi.mock("@/lib/admin/acesso", () => ({ adminAutorizado: mocks.adminAutorizado }));

import { freioManutencao, freioManutencaoPublica } from "./manutencao";

describe("freio de manutenção", () => {
  beforeEach(() => {
    mocks.adminAutorizado.mockReturnValue(false);
    mocks.diarioAtual.mockReset();
  });

  it("não-admin não manda turno", async () => {
    mocks.diarioAtual.mockResolvedValue({
      manutencaoAtual: () => ({ ligada: true, texto: "Fechado para conserto.", ate: null }),
      pessoaExistente: () => ({ email: "ana@escola.test" }),
    });
    const resposta = await freioManutencao("ana");
    expect(resposta?.status).toBe(503);
    const corpo = await resposta!.json() as { error: { code: string; message: string } };
    expect(corpo.error.code).toBe("MANUTENCAO");
    expect(corpo.error.message).toContain("conserto");
  });

  it("admin passa", async () => {
    mocks.adminAutorizado.mockReturnValue(true);
    mocks.diarioAtual.mockResolvedValue({
      manutencaoAtual: () => ({ ligada: true, texto: "Fechado.", ate: null }),
      pessoaExistente: () => ({ email: "dona@yoka.dev" }),
    });
    expect(await freioManutencao("dona")).toBeNull();
  });

  it("recusa mutação pública com o mesmo código e mensagem configurada", async () => {
    mocks.diarioAtual.mockResolvedValue({ manutencaoAtual: () => ({ ligada: true, texto: "Pausa para atualização", ate: null }) });
    const resposta = await freioManutencaoPublica();
    expect(resposta?.status).toBe(503);
    expect(await resposta?.json()).toEqual({ error: { code: "MANUTENCAO", message: "Pausa para atualização" } });
  });

  it("permite mutação pública se a manutenção está desligada", async () => {
    mocks.diarioAtual.mockResolvedValue({ manutencaoAtual: () => ({ ligada: false, texto: "", ate: null }) });
    expect(await freioManutencaoPublica()).toBeNull();
  });
});
