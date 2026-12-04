import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashDoCodigo, type SalaDesafio } from "@/lib/desafio/sala";
import type { Chat } from "@/lib/diario/diario";
import { esquecerLimite } from "@/lib/limite";
import { memoriaVazia } from "@/lib/tutor/types";

const diarioAtual = vi.hoisted(() => vi.fn());
vi.mock("@/lib/diario/arquivo", () => ({ diarioAtual }));
vi.mock("@/lib/api/manutencao", () => ({ freioManutencaoPublica: async () => null }));

import { GET, POST } from "./route";

const CODIGO = "CDEFGH";

function aula(): Chat {
  const sala: SalaDesafio = {
    desafioId: "d-1", hash: hashDoCodigo(CODIGO), codigo: CODIGO, criadoEm: "2026-10-20T12:00:00.000Z",
    gabarito: [{ id: "d1", kind: "multipla", stem: "2+2", choices: [{ key: "A", label: "3" }, { key: "B", label: "4" }], answer: "B", why: "Quatro." }],
    tentativas: [],
  };
  return {
    id: "c1", userId: "ana", title: "Aula", createdAt: sala.criadoEm, updatedAt: sala.criadoEm,
    memory: memoriaVazia(), mindMap: [], messages: [], exam: null, provas: [], desafios: [],
    cartoes: [], desenhos: {}, provaLinks: [], desafioSalas: [sala],
  };
}

const pedido = (ip: string, metodo = "GET", corpo?: unknown) => new Request(`http://localhost/api/desafios/salas/${CODIGO}`, {
  method: metodo,
  headers: { "x-real-ip": ip, "content-type": "application/json" },
  body: corpo ? JSON.stringify(corpo) : undefined,
});
const contexto = (codigo = CODIGO) => ({ params: Promise.resolve({ codigo }) });

describe("limites da sala pública", () => {
  beforeEach(() => {
    esquecerLimite();
    const chat = aula();
    diarioAtual.mockReset().mockResolvedValue({
      acharSalaDesafio: (hash: string) => hash === hashDoCodigo(CODIGO) ? { chat, sala: chat.desafioSalas![0] } : null,
      confirmarEdicao: async () => true,
    });
  });

  it("quem varre códigos é barrado até na sala que existe", async () => {
    expect((await GET(pedido("6.6.6.6"), contexto())).status).toBe(200);
    for (let i = 0; i < 20; i++) {
      expect((await GET(pedido("6.6.6.6"), contexto(`ZZZZZ${"KLMNPQRSTUVWXYZ"[i % 15]}`))).status).toBe(404);
    }
    expect((await GET(pedido("6.6.6.6"), contexto())).status).toBe(429);
    // Outro IP (a turma) continua normal.
    expect((await GET(pedido("1.2.3.4"), contexto())).status).toBe(200);
  });

  it("um IP sozinho não lota a sala de uma vez", async () => {
    const entradas = [];
    for (let i = 0; i < 7; i++) entradas.push((await POST(pedido("6.6.6.6", "POST", { acao: "entrar" }), contexto())).status);
    expect(entradas.slice(0, 6).every((status) => status === 200)).toBe(true);
    expect(entradas[6]).toBe(429);
  });
});
