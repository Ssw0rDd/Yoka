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

process.env.AUTH_SECRET ??= "chave-de-teste-do-lote-rota";

import { DiarioArquivo } from "@/lib/diario/arquivo";
import { esquecerLimite } from "@/lib/limite";
import { POST } from "./route";

let pasta = "";
let diario: TipoDiario;
let ana = "";
let beto = "";

function lote(corpo: unknown) {
  return POST(new Request("http://localhost/api/admin/pessoas/lote", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corpo),
  }));
}

beforeAll(async () => {
  pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-lote-rota-"));
  diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
  estado.diario = diario;
  const a = await diario.criarContaConfirmada("Ana", "ana@example.test", "senha-segura-1");
  const b = await diario.criarContaConfirmada("Beto", "beto@example.test", "senha-segura-2");
  if (!a.ok || !b.ok) throw new Error("contas");
  ana = a.id;
  beto = b.id;
  await diario.garantirPessoaConfirmada({ id: "dona", email: "dona@yoka.dev", nome: "Dona", origem: "google" });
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
  vi.restoreAllMocks();
});

describe("POST /api/admin/pessoas/lote", () => {
  it("quem não é admin recebe 404 e nada muda", async () => {
    auth.mockResolvedValue({ user: { id: ana, email: "ana@example.test" } });
    const antes = diario.consultarAuditoria().length;
    const resposta = await lote({ acao: "plano", ids: [ana, beto], plano: "tutor", dias: 30 });
    expect(resposta.status).toBe(404);
    expect(diario.consultarAuditoria()).toHaveLength(antes);
    expect(diario.planoDe(ana).id).toBe("livre");
  });

  it("valida antes de gravar: ação, campos e teto de 100", async () => {
    const antes = diario.consultarAuditoria().length;
    expect((await lote({ acao: "apagar", ids: [ana] })).status).toBe(400);
    expect((await lote({ acao: "estender", ids: [ana], dias: 0 })).status).toBe(400);
    const cento = Array.from({ length: 101 }, (_, i) => `p${i}`);
    const resposta = await lote({ acao: "zerar", ids: cento });
    expect(resposta.status).toBe(400);
    expect((await resposta.json()).error.message).toMatch(/100/);
    expect(diario.consultarAuditoria()).toHaveLength(antes);
  });

  it("devolve o resultado de cada pessoa e anota uma auditoria por pessoa alterada", async () => {
    const antes = diario.consultarAuditoria().length;
    const resposta = await lote({ acao: "plano", ids: [ana, beto, "fantasma"], plano: "foco", dias: 15 });
    expect(resposta.status).toBe(200);
    const corpo = await resposta.json();
    expect(corpo).toMatchObject({ ok: 2, puladas: 0, erros: 1 });
    expect(corpo.resultados).toEqual([
      { id: ana, status: "ok" },
      { id: beto, status: "ok" },
      { id: "fantasma", status: "erro", mensagem: "Pessoa não encontrada." },
    ]);
    const novas = diario.consultarAuditoria().slice(0, diario.consultarAuditoria().length - antes);
    expect(novas.map((item) => [item.acao, item.alvo, item.adminId]).sort()).toEqual([
      ["plano", `${ana}:foco`, "dona"],
      ["plano", `${beto}:foco`, "dona"],
    ].sort());
    expect(diario.planoDe(ana).id).toBe("foco");
  });

  it("pausa em lote pula a própria conta do admin", async () => {
    const resposta = await lote({ acao: "pausar", ids: ["dona", beto], motivo: "revisão" });
    const corpo = await resposta.json();
    expect(corpo.resultados[0]).toMatchObject({ id: "dona", status: "pulada" });
    expect(diario.bloqueioDe(beto)).toMatchObject({ motivo: "revisão" });
    expect(diario.bloqueioDe("dona")).toBeNull();
    await lote({ acao: "retomar", ids: [beto] });
    expect(diario.bloqueioDe(beto)).toBeNull();
  });

  it("se o disco falha, desfaz o lote inteiro e responde 503", async () => {
    const antes = diario.consultarAuditoria().length;
    vi.spyOn(diario, "garantirGravado").mockRejectedValueOnce(new Error("disco"));
    const resposta = await lote({ acao: "recado", ids: [ana, beto], texto: "Revise células hoje", horas: 2 });
    expect(resposta.status).toBe(503);
    expect(diario.recadoDe(ana)).toBeNull();
    expect(diario.recadoDe(beto)).toBeNull();
    expect(diario.consultarAuditoria()).toHaveLength(antes);
  });
});
