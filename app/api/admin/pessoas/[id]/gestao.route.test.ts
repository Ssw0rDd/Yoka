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

process.env.AUTH_SECRET ??= "chave-de-teste-da-gestao";

import { DiarioArquivo } from "@/lib/diario/arquivo";
import { esquecerLimite } from "@/lib/limite";
import { definirTransporte } from "@/lib/rotina/envio";
import { GET } from "./route";
import { PUT as salvarNota } from "./nota/route";
import { POST as darExtras } from "./extras/route";
import { POST as mandarSenha } from "./senha/route";

let pasta = "";
let diario: TipoDiario;
let ana = "";
const cartas: { para: string; assunto: string; texto: string }[] = [];

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const json = (url: string, method: string, corpo?: unknown) => new Request(`http://localhost${url}`, {
  method,
  headers: { "content-type": "application/json" },
  body: corpo === undefined ? undefined : JSON.stringify(corpo),
});
const ficha = (id: string) => GET(new Request(`http://localhost/api/admin/pessoas/${id}`), ctx(id));
const nota = (id: string, texto: unknown) => salvarNota(json(`/api/admin/pessoas/${id}/nota`, "PUT", { texto }), ctx(id));
const extras = (id: string, quantidade: unknown) => darExtras(json(`/api/admin/pessoas/${id}/extras`, "POST", { quantidade }), ctx(id));
const senha = (id: string) => mandarSenha(json(`/api/admin/pessoas/${id}/senha`, "POST"), ctx(id));
const acoes = (acao: string) => diario.consultarAuditoria().filter((item) => item.acao === acao);

beforeAll(async () => {
  pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-gestao-"));
  diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
  estado.diario = diario;
  const conta = await diario.criarContaConfirmada("Ana", "ana@example.test", "senha-segura-1");
  if (!conta.ok) throw new Error("conta");
  ana = conta.id;
  await diario.garantirPessoaConfirmada({ id: "dona", email: "dona@yoka.dev", nome: "Dona", origem: "google" });
  await diario.garantirPessoaConfirmada({ id: "gui", email: "gui@example.test", nome: "Gui", origem: "google" });
});

afterAll(async () => {
  definirTransporte(null);
  await diario.gravado();
  await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

beforeEach(() => {
  process.env.ADMIN_USER_IDS = "dona";
  process.env.ADMIN_EMAILS = "dona@yoka.dev";
  auth.mockResolvedValue({ user: { id: "dona", email: "dona@yoka.dev" } });
  esquecerLimite();
  cartas.length = 0;
  definirTransporte(async (carta) => {
    cartas.push(carta);
    return true;
  });
});

afterEach(() => {
  for (const nome of ["SMTP_HOST", "SMTP_FROM", "AUTH_URL"]) delete process.env[nome];
});

function comSmtp() {
  process.env.SMTP_HOST = "smtp.example.test";
  process.env.SMTP_FROM = "Yoka <oi@example.test>";
  process.env.AUTH_URL = "https://yoka.example.test";
}

describe("ficha da pessoa", () => {
  it("quem não é admin recebe 404 em todas as rotas e nada muda", async () => {
    auth.mockResolvedValue({ user: { id: ana, email: "ana@example.test" } });
    comSmtp();
    const antes = diario.consultarAuditoria().length;
    expect((await ficha(ana)).status).toBe(404);
    expect((await nota(ana, "x")).status).toBe(404);
    expect((await extras(ana, 5)).status).toBe(404);
    expect((await senha(ana)).status).toBe(404);
    expect(diario.consultarAuditoria()).toHaveLength(antes);
    expect(diario.extrasHoje(ana)).toBe(0);
    expect(cartas).toHaveLength(0);
  });

  it("mostra nota, extras e se dá para redefinir a senha", async () => {
    const resposta = await ficha(ana);
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("cache-control")).toBe("private, no-store");
    expect(await resposta.json()).toMatchObject({
      pessoa: { id: ana, planoAtual: "livre", tetoHoje: 3 },
      nota: null,
      extrasHoje: 0,
      temSenha: true,
      resetDisponivel: false,
    });
    expect((await ficha("ninguem")).status).toBe(404);
  });
});

describe("nota interna", () => {
  it("valida o tamanho, grava, audita sem o texto e aparece na ficha", async () => {
    const antes = acoes("nota").length;
    expect((await nota(ana, "a".repeat(1001))).status).toBe(400);
    expect((await nota(ana, 42)).status).toBe(400);
    expect(acoes("nota")).toHaveLength(antes);

    const resposta = await nota(ana, "Pediu reembolso em 02/12.");
    expect(resposta.status).toBe(200);
    expect((await resposta.json()).nota).toMatchObject({ texto: "Pediu reembolso em 02/12.", adminId: "dona" });
    expect(acoes("nota")[0]).toMatchObject({ alvo: `${ana}:editada`, adminId: "dona" });
    expect(JSON.stringify(acoes("nota"))).not.toContain("reembolso");
    const corpo = await (await ficha(ana)).json();
    expect(corpo.nota.texto).toBe("Pediu reembolso em 02/12.");
    expect(corpo.nomes).toEqual({ dona: "Dona" });

    expect((await nota(ana, "")).status).toBe(200);
    expect(diario.notaDe(ana)).toBeNull();
    expect(acoes("nota")[0]!.alvo).toBe(`${ana}:apagada`);
  });
});

describe("perguntas extras", () => {
  it("aceita de 1 a 100 por vez, soma ao teto de hoje e audita", async () => {
    expect((await extras(ana, 0)).status).toBe(400);
    expect((await extras(ana, 101)).status).toBe(400);
    expect((await extras(ana, 2.5)).status).toBe(400);
    expect((await extras("ninguem", 5)).status).toBe(404);
    const restantes = diario.restantes(ana);
    const resposta = await extras(ana, 5);
    expect(resposta.status).toBe(200);
    expect(await resposta.json()).toMatchObject({ extrasHoje: 5, pessoa: { id: ana, tetoHoje: 8 } });
    expect(diario.restantes(ana)).toBe(restantes + 5);
    expect(acoes("extras")[0]).toMatchObject({ alvo: `${ana}:5`, adminId: "dona" });
  });
});

describe("e-mail de redefinição de senha", () => {
  it("sem SMTP configurado responde 503 e não cria pedido", async () => {
    const antes = acoes("reset-senha").length;
    const resposta = await senha(ana);
    expect(resposta.status).toBe(503);
    expect((await resposta.json()).error.message).toMatch(/e-mail/);
    expect(acoes("reset-senha")).toHaveLength(antes);
    expect(cartas).toHaveLength(0);
  });

  it("conta Google não tem senha para redefinir", async () => {
    comSmtp();
    expect((await senha("gui")).status).toBe(400);
    expect(cartas).toHaveLength(0);
  });

  it("manda o link só para o e-mail da conta, sem devolver o token, e audita", async () => {
    comSmtp();
    const resposta = await senha(ana);
    expect(resposta.status).toBe(200);
    const corpo = await resposta.text();
    expect(corpo).toBe(JSON.stringify({ enviado: true }));
    expect(cartas).toHaveLength(1);
    expect(cartas[0]!.para).toBe("ana@example.test");
    const link = /https:\/\/yoka\.example\.test\/entrar\/senha\?t=(\S+)/.exec(cartas[0]!.texto);
    expect(link).not.toBeNull();
    expect(corpo).not.toContain(decodeURIComponent(link![1]!));
    expect(acoes("reset-senha")[0]).toMatchObject({ alvo: ana, adminId: "dona" });
    // O link é o do fluxo normal: troca a senha.
    expect(await diario.consumirReset(decodeURIComponent(link![1]!), "senha-nova-456")).toBe(true);
  });

  it("limita a três pedidos por pessoa em 15 minutos", async () => {
    comSmtp();
    for (let i = 0; i < 3; i += 1) expect((await senha(ana)).status).toBe(200);
    expect((await senha(ana)).status).toBe(429);
    expect(cartas).toHaveLength(3);
  });

  it("falha do SMTP responde 502 e registra email-falha sem o endereço", async () => {
    comSmtp();
    definirTransporte(async () => false);
    const resposta = await senha(ana);
    expect(resposta.status).toBe(502);
    const falha = diario.consultarRegistros().find((item) => item.tipo === "email-falha");
    expect(falha?.detalhe).toBe("reset");
    expect(JSON.stringify(falha)).not.toContain("ana@example.test");
  });
});
