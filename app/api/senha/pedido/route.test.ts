import { beforeEach, describe, expect, it, vi } from "vitest";
import { AVISO_RESET } from "@/lib/identidade/reset";
import { definirTransporte } from "@/lib/rotina/envio";

const mocks = vi.hoisted(() => ({
  diarioAtual: vi.fn(),
}));

vi.mock("@/lib/diario/arquivo", () => ({ diarioAtual: mocks.diarioAtual }));
vi.mock("@/lib/limite", () => ({ permitir: () => true }));

import { POST } from "./route";

describe("pedido de reset", () => {
  beforeEach(() => {
    definirTransporte(null);
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_FROM;
    delete process.env.AUTH_URL;
    delete process.env.NEXTAUTH_URL;
    mocks.diarioAtual.mockReset();
  });

  it("responde igual com ou sem conta", async () => {
    mocks.diarioAtual.mockResolvedValue({
      pedirReset: () => null,
      garantirGravado: async () => {},
    });
    const sem = await POST(new Request("http://localhost/api/senha/pedido", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "ninguem@escola.test" }),
    }));
    mocks.diarioAtual.mockResolvedValue({
      pedirReset: () => "token-secreto",
      garantirGravado: async () => {},
    });
    const com = await POST(new Request("http://localhost/api/senha/pedido", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "ana@escola.test" }),
    }));
    const a = await sem.json() as { aviso: string };
    const b = await com.json() as { aviso: string };
    expect(sem.status).toBe(200);
    expect(com.status).toBe(200);
    expect(a.aviso).toBe(AVISO_RESET);
    expect(b.aviso).toBe(AVISO_RESET);
    expect(JSON.stringify(b)).not.toContain("token-secreto");
  });

  it("grava o token antes de entregar a carta", async () => {
    const ordem: string[] = [];
    process.env.SMTP_HOST = "smtp.exemplo.test";
    process.env.SMTP_FROM = "ajuda@yoka.test";
    process.env.AUTH_URL = "https://yoka.test";
    definirTransporte(async () => { ordem.push("enviado"); return true; });
    mocks.diarioAtual.mockResolvedValue({
      pedirReset: () => "x".repeat(32),
      garantirGravado: async () => { ordem.push("gravado"); },
    });
    const resposta = await POST(new Request("http://localhost/api/senha/pedido", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "ana@escola.test" }),
    }));
    expect(resposta.status).toBe(200);
    expect(ordem).toEqual(["gravado", "enviado"]);
  });

  it("registra falha de envio sem expor e-mail ou token e mantém a resposta pública", async () => {
    const ordem: string[] = [];
    const registrarLog = vi.fn(() => { ordem.push("logado"); });
    process.env.SMTP_HOST = "smtp.exemplo.test";
    process.env.SMTP_FROM = "ajuda@yoka.test";
    process.env.AUTH_URL = "https://yoka.test";
    definirTransporte(async () => { ordem.push("falha-smtp"); return false; });
    mocks.diarioAtual.mockResolvedValue({
      pedirReset: () => "x".repeat(32),
      garantirGravado: async () => { ordem.push("gravado"); },
      registrarLog,
    });
    const resposta = await POST(new Request("http://localhost/api/senha/pedido", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "ana@escola.test" }),
    }));
    expect(resposta.status).toBe(200);
    expect(await resposta.json()).toEqual({ ok: true, aviso: AVISO_RESET });
    expect(ordem).toEqual(["gravado", "falha-smtp", "logado", "gravado"]);
    expect(registrarLog).toHaveBeenCalledWith("email-falha", "reset");
  });

  it("não envia token sem gravação, mantendo o mesmo aviso público", async () => {
    const enviar = vi.fn(async () => true);
    process.env.SMTP_HOST = "smtp.exemplo.test";
    process.env.SMTP_FROM = "ajuda@yoka.test";
    process.env.AUTH_URL = "https://yoka.test";
    definirTransporte(enviar);
    mocks.diarioAtual.mockResolvedValue({
      pedirReset: () => "x".repeat(32),
      garantirGravado: async () => { throw new Error("disco"); },
    });
    const resposta = await POST(new Request("http://localhost/api/senha/pedido", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "ana@escola.test" }),
    }));
    expect(resposta.status).toBe(200);
    await expect(resposta.json()).resolves.toEqual({ ok: true, aviso: AVISO_RESET });
    expect(enviar).not.toHaveBeenCalled();
  });

  it("usa apenas o domínio configurado, mesmo que o pedido chegue com outro host", async () => {
    const cartas: string[] = [];
    process.env.SMTP_HOST = "smtp.exemplo.test";
    process.env.SMTP_FROM = "ajuda@yoka.test";
    process.env.AUTH_URL = "https://yoka.test/api/auth";
    definirTransporte(async ({ texto }) => { cartas.push(texto); return true; });
    mocks.diarioAtual.mockResolvedValue({
      pedirReset: () => "x".repeat(32),
      garantirGravado: async () => {},
    });
    await POST(new Request("https://atacante.test/api/senha/pedido", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "ana@escola.test" }),
    }));
    expect(cartas).toHaveLength(1);
    expect(cartas[0]).toContain("https://yoka.test/entrar/senha?t=");
    expect(cartas[0]).not.toContain("atacante.test");
  });

  it("não cria token quando falta origem pública confiável", async () => {
    process.env.SMTP_HOST = "smtp.exemplo.test";
    process.env.SMTP_FROM = "ajuda@yoka.test";
    const pedirReset = vi.fn();
    mocks.diarioAtual.mockResolvedValue({ pedirReset, garantirGravado: vi.fn() });
    const resposta = await POST(new Request("https://atacante.test/api/senha/pedido", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "ana@escola.test" }),
    }));
    expect(resposta.status).toBe(200);
    expect(mocks.diarioAtual).not.toHaveBeenCalled();
    expect(pedirReset).not.toHaveBeenCalled();
  });

  it("aceita NEXTAUTH_URL como origem canônica", async () => {
    const cartas: string[] = [];
    process.env.SMTP_HOST = "smtp.exemplo.test";
    process.env.SMTP_FROM = "ajuda@yoka.test";
    process.env.NEXTAUTH_URL = "https://legado.yoka.test";
    definirTransporte(async ({ texto }) => { cartas.push(texto); return true; });
    mocks.diarioAtual.mockResolvedValue({
      pedirReset: () => "x".repeat(32),
      garantirGravado: async () => {},
    });
    await POST(new Request("https://atacante.test/api/senha/pedido", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "ana@escola.test" }),
    }));
    expect(cartas[0]).toContain("https://legado.yoka.test/entrar/senha?t=");
  });
});
