import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  exigirAdmin: vi.fn(),
  listarPessoas: vi.fn(),
  consultarAuditoria: vi.fn(),
  consultarRegistros: vi.fn(),
  nomesDe: vi.fn(),
}));

vi.mock("@/lib/admin/acesso", () => ({ exigirAdmin: mocks.exigirAdmin }));

import { GET as pessoas } from "./pessoas/route";
import { GET as auditoria } from "./auditoria/route";
import { GET as registros } from "./registros/route";

beforeEach(() => {
  mocks.listarPessoas.mockReset().mockReturnValue([
    { id: "u1", nome: "Ana Maria", email: "ana@exemplo.com" },
    { id: "u2", nome: "Anália", email: "analia@exemplo.com" },
    { id: "u3", nome: "Beto", email: "beto@exemplo.com" },
  ]);
  mocks.consultarAuditoria.mockReset().mockReturnValue([
    { id: "a3", adminId: "dona", acao: "plano", alvo: "u1", em: "2026-11-15T12:00:00.000Z" },
    { id: "a2", adminId: "dona", acao: "manutencao", alvo: "ligada", em: "2026-11-14T12:00:00.000Z" },
    { id: "a1", adminId: "dona", acao: "plano", alvo: "u2", em: "2026-11-13T12:00:00.000Z" },
  ]);
  mocks.consultarRegistros.mockReset().mockReturnValue([
    { id: "r3", tipo: "gateway", detalhe: "triagem: HTTP 503", em: "2026-11-15T12:00:00.000Z", userId: "u1" },
    { id: "r2", tipo: "reset", detalhe: "pedido", em: "2026-11-14T12:00:00.000Z" },
    { id: "r1", tipo: "gateway", detalhe: "prova: prazo", em: "2026-11-13T12:00:00.000Z", userId: "u2" },
  ]);
  mocks.nomesDe.mockReset().mockImplementation((ids: Iterable<string>) => {
    const conhecidos: Record<string, string> = { u1: "Ana Maria", u2: "Anália", dona: "Dona" };
    return Object.fromEntries([...ids].filter((id) => id in conhecidos).map((id) => [id, conhecidos[id]]));
  });
  mocks.exigirAdmin.mockReset().mockResolvedValue({
    ok: true, userId: "dona", diario: {
      listarPessoas: mocks.listarPessoas,
      consultarAuditoria: mocks.consultarAuditoria,
      consultarRegistros: mocks.consultarRegistros,
      nomesDe: mocks.nomesDe,
    },
  });
});

describe("consultas administrativas", () => {
  it("não consulta o caderno sem autorização administrativa", async () => {
    mocks.exigirAdmin.mockResolvedValueOnce({ ok: false, resposta: new Response(null, { status: 404 }) });
    expect((await pessoas(new Request("http://localhost/api/admin/pessoas"))).status).toBe(404);
    expect(mocks.listarPessoas).not.toHaveBeenCalled();
  });

  it("filtra pessoas sem acentos e pagina com total e sem cache", async () => {
    const resposta = await pessoas(new Request("http://localhost/api/admin/pessoas?q=ana&pagina=2&tamanho=1"));
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("cache-control")).toBe("private, no-store");
    expect(await resposta.json()).toEqual({ itens: [{ id: "u2", nome: "Anália", email: "analia@exemplo.com" }], pagina: 2, tamanho: 1, total: 2, paginas: 2 });
  });

  it("limita paginação e rejeita parâmetros inválidos", async () => {
    const resposta = await pessoas(new Request("http://localhost/api/admin/pessoas?tamanho=101"));
    expect(resposta.status).toBe(400);
    expect(mocks.listarPessoas).not.toHaveBeenCalled();
    expect((await auditoria(new Request("http://localhost/api/admin/auditoria?pagina=0"))).status).toBe(400);
    expect(mocks.consultarAuditoria).not.toHaveBeenCalled();
  });

  it("filtra auditoria por ação ou alvo e pagina do mais recente", async () => {
    const resposta = await auditoria(new Request("http://localhost/api/admin/auditoria?q=plano&tamanho=1&pagina=2"));
    expect(resposta.status).toBe(200);
    expect(await resposta.json()).toEqual({
      itens: [{ id: "a1", adminId: "dona", acao: "plano", alvo: "u2", em: "2026-11-13T12:00:00.000Z" }],
      pagina: 2, tamanho: 1, total: 2, paginas: 2,
      // Só os nomes dos IDs desta página.
      nomes: { dona: "Dona", u2: "Anália" },
    });
  });

  it("filtra registros operacionais por tipo e pagina sem cache", async () => {
    const resposta = await registros(new Request("http://localhost/api/admin/registros?tipo=gateway&pagina=2&tamanho=1"));
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("cache-control")).toBe("private, no-store");
    expect(await resposta.json()).toEqual({
      itens: [{ id: "r1", tipo: "gateway", detalhe: "prova: prazo", em: "2026-11-13T12:00:00.000Z", userId: "u2" }],
      pagina: 2, tamanho: 1, total: 2, paginas: 2,
      nomes: { u2: "Anália" },
    });
  });

  it("busca registros pelo rótulo em português e pelo ID da pessoa", async () => {
    const rotulo = await (await registros(new Request("http://localhost/api/admin/registros?q=troca%20de%20senha"))).json();
    expect(rotulo.itens.map((item: { id: string }) => item.id)).toEqual(["r2"]);
    const dono = await (await registros(new Request("http://localhost/api/admin/registros?q=u1"))).json();
    expect(dono.itens.map((item: { id: string }) => item.id)).toEqual(["r3"]);
  });

  it("registros exigem admin e rejeitam tipos desconhecidos", async () => {
    mocks.exigirAdmin.mockResolvedValueOnce({ ok: false, resposta: new Response(null, { status: 404 }) });
    expect((await registros(new Request("http://localhost/api/admin/registros"))).status).toBe(404);
    expect(mocks.consultarRegistros).not.toHaveBeenCalled();
    expect((await registros(new Request("http://localhost/api/admin/registros?tipo=segredo"))).status).toBe(400);
    expect(mocks.consultarRegistros).not.toHaveBeenCalled();
  });
});
