import os from "node:os";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { DiarioArquivo as TipoDiario } from "@/lib/diario/arquivo";

const auth = vi.hoisted(() => vi.fn());
const estado = vi.hoisted(() => ({ diario: null as unknown }));

vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/diario/arquivo", async (original) => ({
  ...(await original<typeof import("@/lib/diario/arquivo")>()),
  diarioAtual: async () => estado.diario,
}));

process.env.AUTH_SECRET ??= "chave-de-teste-da-exportacao";

import { DiarioArquivo } from "@/lib/diario/arquivo";
import { esquecerLimite } from "@/lib/limite";
import { GET } from "./route";

const SENHA = "senha-super-secreta-789";
let pasta = "";
let diario: TipoDiario;
let ana = "";
let token = "";

const exportar = (busca: string) => GET(new Request(`http://localhost/api/admin/exportar${busca}`));
const linhas = (texto: string) => texto.replace(/^\uFEFF/, "").trimEnd().split("\r\n");

beforeAll(async () => {
  pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-exportar-"));
  diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
  estado.diario = diario;
  const conta = await diario.criarContaConfirmada("=HYPERLINK(\"http://mal\")", "ana@example.test", SENHA);
  if (!conta.ok) throw new Error("conta");
  ana = conta.id;
  await diario.garantirPessoaConfirmada({ id: "dona", email: "dona@yoka.dev", nome: "Dona", origem: "google" });
  diario.definirNota(ana, "nota-secreta-da-equipe", "dona");
  token = diario.pedirReset("ana@example.test")!;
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
  esquecerLimite();
});

describe("GET /api/admin/exportar", () => {
  it("quem não é admin recebe 404 e nada é auditado", async () => {
    auth.mockResolvedValue({ user: { id: ana, email: "ana@example.test" } });
    const antes = diario.consultarAuditoria().length;
    expect((await exportar("?recurso=pessoas")).status).toBe(404);
    expect(diario.consultarAuditoria()).toHaveLength(antes);
  });

  it("recusa recurso ou tipo desconhecido", async () => {
    expect((await exportar("?recurso=contas")).status).toBe(400);
    expect((await exportar("?recurso=registros&tipo=segredo")).status).toBe(400);
    expect((await exportar("")).status).toBe(400);
  });

  it("pessoas: CSV como anexo, sem senha, token ou nota, com fórmula neutralizada e auditoria", async () => {
    const resposta = await exportar("?recurso=pessoas");
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(resposta.headers.get("content-disposition")).toMatch(/^attachment; filename="yoka-pessoas-\d{4}-\d{2}-\d{2}\.csv"$/);
    expect(resposta.headers.get("cache-control")).toBe("private, no-store");
    const bytes = new Uint8Array(await resposta.clone().arrayBuffer());
    // BOM UTF-8 para o Excel reconhecer acentos (Response.text() o remove).
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const texto = await resposta.text();
    expect(texto.replace(/^\uFEFF/, "").startsWith("id,nome,email,")).toBe(true);
    expect(texto).toContain("\"'=HYPERLINK(\"\"http://mal\"\")\"");
    for (const proibido of [SENHA, token, "nota-secreta-da-equipe", "senha", "hash"]) expect(texto).not.toContain(proibido);
    expect(linhas(texto)).toHaveLength(3);
    expect(diario.consultarAuditoria()[0]).toMatchObject({ acao: "exportar", alvo: "csv:pessoas:2", adminId: "dona" });
  });

  it("respeita o filtro da tela", async () => {
    const pessoas = linhas(await (await exportar("?recurso=pessoas&q=dona")).text());
    expect(pessoas).toHaveLength(2);
    expect(pessoas[1]).toContain("dona@yoka.dev");
    const registros = linhas(await (await exportar("?recurso=registros&tipo=gateway")).text());
    expect(registros).toHaveLength(2);
    expect(registros[1]).toContain(",gateway,");
    const pagamentos = linhas(await (await exportar("?recurso=pagamentos")).text());
    expect(pagamentos).toEqual(["id,em,pessoa_id,pessoa_nome,plano,valor_centavos,checkout_id"]);
  });
});
