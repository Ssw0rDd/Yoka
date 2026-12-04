import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => vi.fn());
const desfazer = vi.hoisted(() => vi.fn());
const garantirGravado = vi.hoisted(() => vi.fn());
const publicarRecado = vi.hoisted(() => vi.fn());
const revogarSessao = vi.hoisted(() => vi.fn());
const epocaSessao = vi.hoisted(() => vi.fn(() => 3));
const pessoa = vi.hoisted(() => ({ existe: true }));

vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/diario/arquivo", () => ({
  diarioAtual: vi.fn(async () => ({
    bloqueioDe: () => null,
    pessoaExistente: () => (pessoa.existe ? { id: "ana" } : null),
    prepararReversaoPainel: () => desfazer,
    garantirGravado,
    publicarRecado,
    revogarSessao,
    epocaSessao,
  })),
}));

import { POST as recado } from "./route";
import { POST as sessao } from "../sessao/route";

const contexto = { params: Promise.resolve({ id: "ana" }) };

describe("recado e sessão", () => {
  beforeEach(() => {
    process.env.ADMIN_USER_IDS = "dona";
    process.env.ADMIN_EMAILS = "dona@yoka.dev";
    auth.mockResolvedValue({ user: { id: "dona", email: "dona@yoka.dev" } });
    pessoa.existe = true;
    desfazer.mockReset();
    garantirGravado.mockReset().mockResolvedValue(undefined);
    publicarRecado.mockReset().mockReturnValue({ id: "r1", texto: "Revise células", ate: "x", nivel: "aviso" });
    revogarSessao.mockReset().mockReturnValue(true);
    epocaSessao.mockReturnValue(3);
  });

  it("manda recado com nível", async () => {
    const resposta = await recado(new Request("http://localhost/api/admin/pessoas/ana/recado", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ texto: "Revise células", horas: 24, nivel: "aviso" }),
    }), contexto);
    expect(resposta.status).toBe(200);
    expect(publicarRecado).toHaveBeenCalledWith("ana", "Revise células", 24, "aviso", "dona");
  });

  it("sobe a época da sessão e não deixa o admin encerrar a própria", async () => {
    const ok = await sessao(new Request("http://localhost/api/admin/pessoas/ana/sessao", { method: "POST" }), contexto);
    expect(ok.status).toBe(200);
    expect(revogarSessao).toHaveBeenCalledWith("ana", "dona");
    const propria = await sessao(new Request("http://localhost/api/admin/pessoas/dona/sessao", { method: "POST" }), {
      params: Promise.resolve({ id: "dona" }),
    });
    expect(propria.status).toBe(400);
    expect(revogarSessao).toHaveBeenCalledTimes(1);
  });
});
