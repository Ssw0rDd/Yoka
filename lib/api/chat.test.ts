import { beforeEach, describe, expect, it, vi } from "vitest";

const usuarioId = vi.hoisted(() => vi.fn(async (): Promise<string | null> => "ana"));
const diarioAtual = vi.hoisted(() => vi.fn());
const freioBloqueio = vi.hoisted(() => vi.fn(async () => null));
const freioManutencao = vi.hoisted(() => vi.fn(async (): Promise<Response | null> => null));

vi.mock("@/lib/identidade/sessao", () => ({ usuarioId }));
vi.mock("@/lib/diario/arquivo", () => ({ diarioAtual }));
vi.mock("./bloqueio", () => ({ freioBloqueio }));
vi.mock("./manutencao", () => ({ freioManutencao }));

import { abrirChat } from "./chat";

describe("abrir chat", () => {
  beforeEach(() => {
    usuarioId.mockResolvedValue("ana");
    freioBloqueio.mockResolvedValue(null);
    freioManutencao.mockResolvedValue(null);
    diarioAtual.mockResolvedValue({
      ler: (userId: string, id: string) => (userId === "ana" && id === "c1" ? { id: "c1" } : null),
    });
  });

  it("chat de outra pessoa é 404, não 403", async () => {
    const resposta = await abrirChat("chat-da-bia");
    expect(resposta.ok).toBe(false);
    if (resposta.ok) return;
    expect(resposta.resposta.status).toBe(404);
  });

  it("sem sessão é 401", async () => {
    usuarioId.mockResolvedValue(null);
    const resposta = await abrirChat("c1");
    expect(resposta.ok).toBe(false);
    if (resposta.ok) return;
    expect(resposta.resposta.status).toBe(401);
  });

  it("manutenção impede mutação mas preserva leitura do chat", async () => {
    freioManutencao.mockResolvedValue(Response.json({ error: { code: "MANUTENCAO", message: "Voltamos logo." } }, { status: 503 }));

    const escrita = await abrirChat("c1");
    const leitura = await abrirChat("c1", "leitura");

    expect(escrita.ok).toBe(false);
    if (escrita.ok) return;
    expect(escrita.resposta.status).toBe(503);
    expect((await escrita.resposta.json()).error.code).toBe("MANUTENCAO");
    expect(leitura.ok).toBe(true);
  });
});
