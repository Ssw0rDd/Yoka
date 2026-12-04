import type { NextAuthConfig } from "next-auth";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Usuario = { id: string; name: string; email: string };
type Autorizar = (credentials: Record<string, string>) => Promise<Usuario | null>;

const mocks = vi.hoisted(() => ({
  config: null as NextAuthConfig | null,
  autorizar: null as Autorizar | null,
  autenticar: vi.fn((): { id: string; nome: string; email: string } | null => ({ id: "ana", nome: "Ana", email: "ana@exemplo.com" })),
  contaExiste: vi.fn(() => true),
  garantirPessoa: vi.fn(),
  garantirPessoaConfirmada: vi.fn(async () => {}),
  epocaSessao: vi.fn(() => 0),
}));

vi.mock("next-auth", () => ({ default: (config: NextAuthConfig) => {
  mocks.config = config;
  return { handlers: {}, auth: vi.fn(), signIn: vi.fn(), signOut: vi.fn() };
} }));
vi.mock("next-auth/providers/credentials", () => ({ default: (config: { authorize: Autorizar }) => {
  mocks.autorizar = config.authorize;
  return { id: "conta", type: "credentials" };
} }));
vi.mock("next-auth/providers/google", () => ({ default: () => ({ id: "google", type: "oauth" }) }));
vi.mock("@/lib/diario/arquivo", () => ({ diarioAtual: async () => ({
  autenticar: mocks.autenticar,
  contaExiste: mocks.contaExiste,
  garantirPessoa: mocks.garantirPessoa,
  garantirPessoaConfirmada: mocks.garantirPessoaConfirmada,
  epocaSessao: mocks.epocaSessao,
}) }));

import "./auth";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";

describe("login de conta local", () => {
  beforeEach(() => {
    mocks.autenticar.mockReset().mockReturnValue({ id: "ana", nome: "Ana", email: "ana@exemplo.com" });
    mocks.contaExiste.mockReset().mockReturnValue(true);
    mocks.garantirPessoa.mockClear();
    mocks.garantirPessoaConfirmada.mockReset().mockResolvedValue(undefined);
    mocks.epocaSessao.mockReset().mockReturnValue(0);
  });

  it("não recria a pessoa nem emite sessão se a conta foi excluída após conferir a senha", async () => {
    const autorizar = mocks.autorizar;
    const jwt = mocks.config?.callbacks?.jwt;
    if (!autorizar || !jwt) throw new Error("Callbacks ausentes");
    const usuario = await autorizar({ email: "ana@exemplo.com", senha: "senha-segura" });
    if (!usuario) throw new Error("Conta de teste ausente");
    mocks.contaExiste.mockReturnValue(false);

    const token = await jwt({ token: {}, user: { id: usuario.id, name: usuario.name, email: usuario.email }, account: { provider: "conta" } } as Parameters<typeof jwt>[0]);
    expect(token).toBeNull();
    expect(mocks.garantirPessoa).not.toHaveBeenCalled();
  });

  it("espera a exclusão na fila antes de emitir o token", async () => {
    const jwt = mocks.config?.callbacks?.jwt;
    if (!jwt) throw new Error("Callback ausente");
    let entrou!: () => void;
    let liberar!: () => void;
    const iniciou = new Promise<void>((resolver) => { entrou = resolver; });
    const esperando = new Promise<void>((resolver) => { liberar = resolver; });
    const exclusao = operacaoDoUsuario("ana", async () => { entrou(); await esperando; });
    await iniciou;

    const token = jwt({ token: {}, user: { id: "ana" }, account: { provider: "conta" } } as Parameters<typeof jwt>[0]);
    await new Promise((resolver) => setTimeout(resolver, 0));
    mocks.contaExiste.mockReturnValue(false);
    liberar();
    await exclusao;
    await expect(token).resolves.toBeNull();
    expect(mocks.garantirPessoa).not.toHaveBeenCalled();
  });

  it("mantém o login de uma credencial válida", async () => {
    const jwt = mocks.config?.callbacks?.jwt;
    if (!jwt) throw new Error("Callback ausente");
    const token = await jwt({ token: {}, user: { id: "ana", name: "Ana", email: "ana@exemplo.com" }, account: { provider: "conta" } } as Parameters<typeof jwt>[0]);
    expect(token).toMatchObject({ sub: "ana", epocaSessao: 0 });
    expect(mocks.garantirPessoaConfirmada).toHaveBeenCalledWith({ id: "ana", email: "ana@exemplo.com", nome: "Ana", origem: "conta" });
  });

  it("limita tentativas mesmo quando chamam o provedor de credenciais diretamente", async () => {
    const autorizar = mocks.autorizar;
    if (!autorizar) throw new Error("Provedor ausente");
    const email = "acesso-direto@exemplo.com";
    for (let tentativa = 0; tentativa < 8; tentativa++) {
      await autorizar({ email, senha: "senha-errada" });
    }
    expect(mocks.autenticar).toHaveBeenCalledTimes(8);
    await expect(autorizar({ email, senha: "senha-errada" })).resolves.toBeNull();
    expect(mocks.autenticar).toHaveBeenCalledTimes(8);
  });

  it("recusa uma senha enorme antes de calcular o hash", async () => {
    const autorizar = mocks.autorizar;
    if (!autorizar) throw new Error("Provedor ausente");
    await expect(autorizar({ email: "senha-enorme@exemplo.com", senha: "x".repeat(100_000) })).resolves.toBeNull();
    expect(mocks.autenticar).not.toHaveBeenCalled();
  });

  it("espera a pessoa do Google chegar ao disco antes de emitir o token", async () => {
    const jwt = mocks.config?.callbacks?.jwt;
    if (!jwt) throw new Error("Callback ausente");
    let gravado!: () => void;
    mocks.garantirPessoaConfirmada.mockImplementationOnce(() => new Promise<void>((resolver) => { gravado = resolver; }));
    let concluiu = false;
    const token = Promise.resolve(jwt({ token: {}, user: { id: "google-ana", name: "Ana", email: "ana@exemplo.com" }, account: { provider: "google" } } as Parameters<typeof jwt>[0]))
      .then((resultado) => { concluiu = true; return resultado; });
    await new Promise((resolver) => setTimeout(resolver, 0));
    expect(concluiu).toBe(false);
    gravado();
    await expect(token).resolves.toMatchObject({ sub: "google-ana", epocaSessao: 0 });
  });

  it("recusa a sessão quando o disco não guarda a pessoa", async () => {
    const jwt = mocks.config?.callbacks?.jwt;
    if (!jwt) throw new Error("Callback ausente");
    mocks.garantirPessoaConfirmada.mockRejectedValueOnce(new Error("disco"));
    const token = await jwt({ token: {}, user: { id: "google-ana", name: "Ana" }, account: { provider: "google" } } as Parameters<typeof jwt>[0]);
    expect(token).toBeNull();
  });
});
