import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  diarioAtual: vi.fn(),
}));

vi.mock("@/lib/diario/arquivo", () => ({ diarioAtual: mocks.diarioAtual }));
vi.mock("@/lib/limite", () => ({ permitir: () => true }));

import { POST } from "./route";

describe("troca de senha", () => {
  beforeEach(() => {
    mocks.diarioAtual.mockReset();
  });

  it("token podre não troca", async () => {
    const consumirReset = vi.fn(async () => false);
    mocks.diarioAtual.mockResolvedValue({
      consumirReset,
      garantirGravado: async () => {},
    });
    const resposta = await POST(new Request("http://localhost/api/senha/troca", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: "abc", senha: "senha-nova-12" }),
    }));
    expect(resposta.status).toBe(400);
    expect(consumirReset).not.toHaveBeenCalled();
  });

  it("token válido troca e não devolve sessão", async () => {
    const consumirReset = vi.fn(async () => true);
    mocks.diarioAtual.mockResolvedValue({
      consumirReset,
      garantirGravado: async () => {},
    });
    const token = "abc_def-1234567890ABCDEF";
    const resposta = await POST(new Request("http://localhost/api/senha/troca", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, senha: "senha-nova-12" }),
    }));
    const corpo = await resposta.json() as Record<string, unknown>;
    expect(resposta.status).toBe(200);
    expect(consumirReset).toHaveBeenCalledWith(token, "senha-nova-12");
    expect(corpo).not.toHaveProperty("token");
    expect(corpo).not.toHaveProperty("session");
  });

  it("falha ao confirmar a senha responde erro recuperável", async () => {
    mocks.diarioAtual.mockResolvedValue({
      consumirReset: async () => { throw new Error("disco"); },
      garantirGravado: async () => {},
    });
    const resposta = await POST(new Request("http://localhost/api/senha/troca", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: "abc_def-1234567890ABCDEF", senha: "senha-nova-12" }),
    }));
    expect(resposta.status).toBe(503);
    expect(JSON.stringify(await resposta.json())).not.toContain("disco");
  });
});
