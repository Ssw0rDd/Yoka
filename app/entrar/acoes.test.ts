import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(async () => {}),
  diarioAtual: vi.fn(),
}));

vi.mock("@/auth", () => ({ signIn: mocks.signIn, signOut: vi.fn() }));
vi.mock("next-auth", () => ({ AuthError: class AuthError extends Error {} }));
vi.mock("@/lib/diario/arquivo", () => ({ diarioAtual: mocks.diarioAtual }));
vi.mock("@/lib/admin/emails", () => ({ emailReservadoParaAdmin: () => false }));
vi.mock("@/lib/limite", () => ({ permitir: () => true }));

import { criarConta } from "./acoes";

describe("cadastro", () => {
  beforeEach(() => {
    mocks.signIn.mockClear();
    mocks.diarioAtual.mockReset();
  });

  it("não inicia sessão se a conta não foi guardada no disco", async () => {
    mocks.diarioAtual.mockResolvedValue({
      criarConta: () => ({ ok: true, id: "u1", nome: "Ana" }),
      criarContaConfirmada: async () => { throw new Error("disco"); },
    });
    const dados = new FormData();
    dados.set("nome", "Ana");
    dados.set("email", "ana@exemplo.com");
    dados.set("senha", "senha-segura");
    expect(await criarConta("", dados)).toBe("Não consegui guardar a conta. Tente de novo.");
    expect(mocks.signIn).not.toHaveBeenCalled();
  });

  it("não inicia sessão se a manutenção começa durante o cadastro", async () => {
    mocks.diarioAtual.mockResolvedValue({ criarContaConfirmada: async () => ({ ok: false, motivo: "manutencao" }) });
    const dados = new FormData();
    dados.set("nome", "Ana");
    dados.set("email", "ana@exemplo.com");
    dados.set("senha", "senha-segura");
    expect(await criarConta("", dados)).toBe("O Yoka está em manutenção. Tente de novo em instantes.");
    expect(mocks.signIn).not.toHaveBeenCalled();
  });
});
