import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apagarFoto: vi.fn(async () => {}),
  gravarFoto: vi.fn(async () => {}),
  lerFoto: vi.fn(),
  excluirUsuario: vi.fn(),
}));

vi.mock("@/lib/identidade/sessao", () => ({ usuarioId: async () => "u1" }));
vi.mock("@/lib/limite", () => ({ permitir: () => true }));
vi.mock("@/lib/diario/foto", () => mocks);
vi.mock("@/lib/diario/arquivo", () => ({
  diarioAtual: async () => ({ excluirUsuario: mocks.excluirUsuario }),
}));

import { DELETE } from "./route";
import { operacaoDoPainel } from "@/lib/diario/operacao-usuario";

describe("exclusão de conta", () => {
  beforeEach(() => {
    mocks.excluirUsuario.mockReset();
    mocks.gravarFoto.mockClear();
    mocks.lerFoto.mockReset();
    mocks.apagarFoto.mockClear();
  });

  it("restaura a foto se a exclusão do caderno falha", async () => {
    const bytes = Buffer.from([0xff, 0xd8, 0xff]);
    mocks.lerFoto.mockResolvedValue({ bytes, tipo: "image/jpeg" });
    mocks.excluirUsuario.mockRejectedValue(new Error("disco"));
    const resposta = await DELETE();
    expect(resposta.status).toBe(503);
    expect(mocks.gravarFoto).toHaveBeenCalledWith("u1", bytes);
  });

  it("espera alterações do painel antes de remover os dados da conta", async () => {
    mocks.lerFoto.mockResolvedValue(null);
    mocks.excluirUsuario.mockResolvedValue(undefined);
    let entrou!: () => void;
    let liberar!: () => void;
    const iniciou = new Promise<void>((resolver) => { entrou = resolver; });
    const esperando = new Promise<void>((resolver) => { liberar = resolver; });
    const painel = operacaoDoPainel(async () => { entrou(); await esperando; });
    await iniciou;

    const exclusao = DELETE();
    await new Promise((resolver) => setTimeout(resolver, 0));
    expect(mocks.excluirUsuario).not.toHaveBeenCalled();
    liberar();
    await painel;
    expect((await exclusao).status).toBe(204);
  });
});
