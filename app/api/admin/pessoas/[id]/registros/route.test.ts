import os from "node:os";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { DiarioArquivo as TipoDiario } from "@/lib/diario/arquivo";

const auth = vi.hoisted(() => vi.fn());
const estado = vi.hoisted(() => ({ diario: null as unknown }));

vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/diario/arquivo", async (original) => ({
  ...(await original<typeof import("@/lib/diario/arquivo")>()),
  diarioAtual: async () => estado.diario,
}));

process.env.AUTH_SECRET ??= "chave-de-teste-da-linha-do-tempo";

import { DiarioArquivo } from "@/lib/diario/arquivo";
import { GET } from "./route";

const SENHA = "senha-super-secreta-123";
let pasta = "";
let diario: TipoDiario;
let ana = "";
let beto = "";
let token = "";

function pedir(id: string, busca = "") {
  return GET(new Request(`http://localhost/api/admin/pessoas/${id}/registros${busca}`), { params: Promise.resolve({ id }) });
}

beforeAll(async () => {
  pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-linha-"));
  diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
  estado.diario = diario;
  const contaAna = await diario.criarContaConfirmada("Ana", "ana@example.test", SENHA);
  const contaBeto = await diario.criarContaConfirmada("Beto", "beto@example.test", "outra-senha-456");
  if (!contaAna.ok || !contaBeto.ok) throw new Error("contas");
  ana = contaAna.id;
  beto = contaBeto.id;
  await diario.garantirPessoaConfirmada({ id: "dona", email: "dona@yoka.dev", nome: "Dona", origem: "google" });
  expect(await diario.autenticar("ana@example.test", "senha-errada-000")).toBeNull();
  token = diario.pedirReset("ana@example.test")!;
  for (let i = 0; i < 3; i += 1) diario.reservarPergunta(ana);
  diario.devolverPergunta(ana);
  diario.reservarPergunta(beto);
  diario.definirPlano(ana, "foco", "2099-01-01T00:00:00.000Z", "dona");
  diario.estender(ana, 30, "dona");
  diario.bloquear(beto, true, "dona", { motivo: "teste" });
  diario.registrarLog("gateway", "triagem: HTTP 503");
  await diario.garantirGravado();
});

afterAll(async () => {
  await diario.gravado();
  await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

beforeEach(() => {
  process.env.ADMIN_USER_IDS = "dona";
  process.env.ADMIN_EMAILS = "dona@yoka.dev";
  auth.mockResolvedValue({ user: { id: "dona", email: "dona@yoka.dev" } });
});

afterEach(() => {
  delete process.env.ADMIN_USER_IDS;
  delete process.env.ADMIN_EMAILS;
});

describe("GET /api/admin/pessoas/:id/registros", () => {
  it("sem sessão, ou com e-mail de admin e outro ID, responde 404 sem ler a linha do tempo", async () => {
    const espiao = vi.spyOn(diario, "linhaDoTempo");
    auth.mockResolvedValueOnce(null);
    expect((await pedir(ana)).status).toBe(404);
    auth.mockResolvedValueOnce({ user: { id: ana, email: "ana@example.test" } });
    expect((await pedir(ana)).status).toBe(404);
    auth.mockResolvedValueOnce({ user: { id: "intruso", email: "dona@yoka.dev" } });
    const negado = await pedir(ana);
    expect(negado.status).toBe(404);
    expect(JSON.stringify(await negado.json())).not.toContain("turno");
    expect(espiao).not.toHaveBeenCalled();
    espiao.mockRestore();
  });

  it("traz só a linha do tempo da pessoa, do mais novo ao mais velho, com auditoria e sem cache", async () => {
    const resposta = await pedir(ana, "?tamanho=100");
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("cache-control")).toBe("private, no-store");
    const corpo = await resposta.json();
    const tipos = corpo.itens.map((item: { tipo: string }) => item.tipo);
    expect(tipos).toEqual(expect.arrayContaining(["cadastro", "login-recusado", "reset", "turno", "auditoria"]));
    expect(tipos).not.toContain("gateway");
    expect(corpo.total).toBe(corpo.itens.length);
    const instantes = corpo.itens.map((item: { em: string }) => item.em);
    expect(instantes).toEqual([...instantes].sort().reverse());
    const acoes = corpo.itens.filter((item: { origem: string }) => item.origem === "auditoria");
    expect(acoes.map((item: { acao: string }) => item.acao).sort()).toEqual(["estender", "plano"]);
    expect(acoes.find((item: { acao: string }) => item.acao === "plano")).toMatchObject({ detalhe: "foco", adminId: "dona" });
    expect(corpo.nomes).toEqual({ dona: "Dona" });
    expect(corpo.porTipo).toMatchObject({ turno: 4, auditoria: 2, cadastro: 1 });
    expect(corpo.atividade).toHaveLength(14);
    expect(corpo.atividade.at(-1).total).toBeGreaterThanOrEqual(4);
    expect(corpo.atividade.at(-1).alertas).toBeGreaterThanOrEqual(2);
  });

  it("nunca devolve senha, hash, token, e-mail ou dados de outra pessoa", async () => {
    const texto = await (await pedir(ana, "?tamanho=100")).text();
    expect(texto).not.toContain(SENHA);
    expect(texto).not.toContain(token);
    expect(texto).not.toMatch(/scrypt|\$2[aby]\$|senha"\s*:/i);
    expect(texto).not.toContain("ana@example.test");
    expect(texto).not.toContain(beto);
    expect(texto).not.toContain("teste");
    expect(texto).not.toContain("userId");
  });

  it("filtra por tipo, busca sem acento e pagina", async () => {
    const turnos = await (await pedir(ana, "?tipo=turno&tamanho=2&pagina=2")).json();
    expect(turnos).toMatchObject({ pagina: 2, tamanho: 2, total: 4, paginas: 2 });
    expect(turnos.itens).toHaveLength(2);
    expect(turnos.itens.every((item: { tipo: string }) => item.tipo === "turno")).toBe(true);
    const acoes = await (await pedir(ana, "?tipo=auditoria")).json();
    expect(acoes.total).toBe(2);
    const busca = await (await pedir(ana, "?q=DEVOLVIDA")).json();
    expect(busca.total).toBe(1);
    const rotulo = await (await pedir(ana, "?q=troca%20de%20senha")).json();
    expect(rotulo.itens[0]).toMatchObject({ tipo: "reset", detalhe: "pedido" });
  });

  it("recusa consulta inválida e pessoa desconhecida", async () => {
    expect((await pedir(ana, "?tipo=segredo")).status).toBe(400);
    expect((await pedir(ana, "?tamanho=101")).status).toBe(400);
    expect((await pedir(ana, "?pagina=0")).status).toBe(400);
    expect((await pedir("x".repeat(81))).status).toBe(400);
    expect((await pedir("ninguem")).status).toBe(404);
  });
});
