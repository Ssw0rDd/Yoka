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

process.env.AUTH_SECRET ??= "chave-de-teste-das-metricas";

import { DiarioArquivo } from "@/lib/diario/arquivo";
import { GET } from "./route";

let pasta = "";
let diario: TipoDiario;
let ana = "";

function pedir(busca = "") {
  return GET(new Request(`http://localhost/api/admin/metricas${busca}`));
}

beforeAll(async () => {
  pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-metricas-"));
  diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
  estado.diario = diario;
  const conta = await diario.criarContaConfirmada("Ana", "ana@example.test", "senha-segura-1");
  if (!conta.ok) throw new Error("conta");
  ana = conta.id;
  await diario.garantirPessoaConfirmada({ id: "dona", email: "dona@yoka.dev", nome: "Dona", origem: "google" });
  diario.reservarPergunta(ana);
  diario.reservarPergunta(ana);
  diario.devolverPergunta(ana);
  diario.registrarLog("tutor-falha", "chat:timeout", ana);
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

describe("GET /api/admin/metricas", () => {
  it("quem não é admin recebe 404", async () => {
    auth.mockResolvedValue({ user: { id: ana, email: "ana@example.test" } });
    expect((await pedir("?dias=7")).status).toBe(404);
    auth.mockResolvedValue(null);
    expect((await pedir()).status).toBe(404);
  });

  it("aceita só 7, 30 ou 90 dias", async () => {
    expect((await pedir("?dias=14")).status).toBe(400);
    expect((await pedir("?dias=abc")).status).toBe(400);
  });

  it("devolve os números do período sem cache e sem dados pessoais", async () => {
    const resposta = await pedir("?dias=7");
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("cache-control")).toBe("private, no-store");
    const corpo = await resposta.json();
    expect(corpo.dias).toBe(7);
    expect(corpo.porDia).toHaveLength(7);
    expect(corpo.porHora).toHaveLength(24);
    expect(corpo.kpis.perguntas.atual).toBe(1);
    expect(corpo.kpis.pessoasAtivas.atual).toBe(1);
    // Ana (conta) e Dona (Google) se cadastraram agora.
    expect(corpo.kpis.cadastros.atual).toBe(2);
    expect(corpo.kpis.taxaErro.atual).toBe(50);
    expect(corpo.topErros).toEqual([{ tipo: "tutor-falha", detalhe: "chat:timeout", n: 1 }]);
    const texto = JSON.stringify(corpo);
    expect(texto).not.toContain("ana@example.test");
    expect(texto).not.toContain(ana);
  });

  it("sem dias usa 30", async () => {
    expect((await (await pedir()).json()).porDia).toHaveLength(30);
  });
});
