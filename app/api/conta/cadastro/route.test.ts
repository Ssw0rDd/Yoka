import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  diarioAtual: vi.fn(),
  permitir: vi.fn(() => true),
  freioManutencaoPublica: vi.fn(async (): Promise<Response | null> => null),
}));

vi.mock("@/lib/diario/arquivo", () => ({ diarioAtual: mocks.diarioAtual }));
vi.mock("@/lib/limite", () => ({ permitir: mocks.permitir }));
vi.mock("@/lib/api/manutencao", () => ({ freioManutencaoPublica: mocks.freioManutencaoPublica }));

import { POST } from "./route";

function pedido(dados: unknown, origin = "http://localhost") {
  return new Request("http://localhost/api/conta/cadastro", {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify(dados),
  });
}

describe("cadastro por API", () => {
  beforeEach(() => {
    mocks.diarioAtual.mockReset();
    mocks.permitir.mockReset().mockReturnValue(true);
    mocks.freioManutencaoPublica.mockReset().mockResolvedValue(null);
  });

  it("não cria conta durante manutenção", async () => {
    mocks.freioManutencaoPublica.mockResolvedValue(Response.json({ error: { code: "MANUTENCAO", message: "Em manutenção." } }, { status: 503 }));
    const resposta = await POST(pedido({ nome: "Ana", email: "ana@exemplo.com", senha: "senha-segura" }));
    expect(resposta.status).toBe(503);
    expect((await resposta.json()).error.code).toBe("MANUTENCAO");
    expect(mocks.diarioAtual).not.toHaveBeenCalled();
  });

  it("revalida manutenção depois de ler e validar o pedido", async () => {
    mocks.freioManutencaoPublica.mockResolvedValueOnce(null).mockResolvedValueOnce(
      Response.json({ error: { code: "MANUTENCAO", message: "Em manutenção." } }, { status: 503 }),
    );
    const resposta = await POST(pedido({ nome: "Ana", email: "ana@exemplo.com", senha: "senha-segura" }));
    expect(resposta.status).toBe(503);
    expect(mocks.diarioAtual).not.toHaveBeenCalled();
  });

  it("confirma o cadastro sem devolver credenciais nem iniciar sessão", async () => {
    mocks.diarioAtual.mockResolvedValue({
      criarContaConfirmada: async () => ({ ok: true, id: "u1", nome: "Ana" }),
    });

    const resposta = await POST(pedido({ nome: "Ana", email: "ANA@exemplo.com", senha: "senha-segura" }));

    expect(resposta.status).toBe(201);
    expect(await resposta.json()).toEqual({ ok: true });
  });

  it("não publica sucesso se o caderno falha ao gravar", async () => {
    mocks.diarioAtual.mockResolvedValue({ criarContaConfirmada: async () => { throw new Error("disco"); } });

    const resposta = await POST(pedido({ nome: "Ana", email: "ana@exemplo.com", senha: "senha-segura" }));

    expect(resposta.status).toBe(503);
    expect(await resposta.json()).toEqual({ error: { code: "INTERNO", message: "Não consegui guardar a conta. Tente de novo." } });
  });

  it("informa manutenção se ela começa enquanto a senha é preparada", async () => {
    mocks.diarioAtual.mockResolvedValue({ criarContaConfirmada: async () => ({ ok: false, motivo: "manutencao" }) });
    const resposta = await POST(pedido({ nome: "Ana", email: "ana@exemplo.com", senha: "senha-segura" }));
    expect(resposta.status).toBe(503);
    expect((await resposta.json()).error.code).toBe("MANUTENCAO");
  });

  it("recusa conta repetida e entrada de outra origem", async () => {
    mocks.diarioAtual.mockResolvedValue({ criarContaConfirmada: async () => ({ ok: false, motivo: "existe" }) });

    const repetida = await POST(pedido({ nome: "Ana", email: "ana@exemplo.com", senha: "senha-segura" }));
    const outraOrigem = await POST(pedido({ nome: "Ana", email: "ana@exemplo.com", senha: "senha-segura" }, "https://outro.example"));

    expect(repetida.status).toBe(409);
    expect((await repetida.json()).error.code).toBe("CONFLITO");
    expect(outraOrigem.status).toBe(400);
    expect(mocks.diarioAtual).toHaveBeenCalledTimes(1);
  });

  it("limita tentativas antes de criar uma conta", async () => {
    mocks.permitir.mockReturnValue(false);

    const resposta = await POST(pedido({ nome: "Ana", email: "ana@exemplo.com", senha: "senha-segura" }));

    expect(resposta.status).toBe(429);
    expect((await resposta.json()).error.code).toBe("LIMITE");
    expect(mocks.diarioAtual).not.toHaveBeenCalled();
  });
});
