import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Chat, LinkProva } from "@/lib/diario/diario";
import { memoriaVazia } from "@/lib/tutor/types";
import { hashDoToken } from "@/lib/prova/token";

const diarioAtual = vi.hoisted(() => vi.fn());
const freioManutencaoPublica = vi.hoisted(() => vi.fn(async (): Promise<Response | null> => null));
vi.mock("@/lib/diario/arquivo", () => ({ diarioAtual }));
vi.mock("@/lib/limite", () => ({ permitir: () => true }));
vi.mock("@/lib/api/manutencao", () => ({ freioManutencaoPublica }));

import { GET, POST } from "./route";

const TOKEN = "abcdefghijklmnopqrstuvwx";

function link(parcial: Partial<LinkProva> = {}): LinkProva {
  return {
    provaId: "p1",
    hash: hashDoToken(TOKEN),
    criadoEm: "2026-10-20T12:00:00.000Z",
    revogado: false,
    teto: 80,
    gabarito: [{ id: "q1", kind: "multipla", stem: "2+2", choices: [{ key: "A", label: "3" }, { key: "B", label: "4" }], answer: "B", why: "Quatro." }],
    tentativas: [],
    ...parcial,
  };
}

function chatComLink(item: LinkProva): Chat {
  return {
    id: "c1",
    userId: "ana",
    title: "Aula",
    createdAt: "2026-10-20T12:00:00.000Z",
    updatedAt: "2026-10-20T12:00:00.000Z",
    memory: { ...memoriaVazia(), subject: "Álgebra" },
    mindMap: [],
    messages: [],
    exam: null,
    provas: [{
      id: "p1",
      createdAt: "2026-10-20T12:00:00.000Z",
      items: [{ id: "q1", kind: "multipla", stem: "2+2", choices: [{ key: "A", label: "3" }, { key: "B", label: "4" }] }],
      respostas: null,
      resultados: null,
      score: null,
      praise: "",
      critique: "",
    }],
    cartoes: [],
    desenhos: {},
    provaLinks: [item],
  };
}

describe("prova pública", () => {
  beforeEach(() => {
    diarioAtual.mockReset();
    freioManutencaoPublica.mockReset().mockResolvedValue(null);
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-22T12:00:00.000Z"));
  });

  it("manutenção permite ler a prova, mas recusa entrega sem gravar tentativa", async () => {
    const aula = chatComLink(link());
    const confirmarEdicao = vi.fn();
    diarioAtual.mockResolvedValue({ acharLinkProva: () => ({ chat: aula, link: aula.provaLinks![0] }), confirmarEdicao });
    freioManutencaoPublica.mockResolvedValue(Response.json({ error: { code: "MANUTENCAO", message: "Em manutenção." } }, { status: 503 }));
    const contexto = { params: Promise.resolve({ token: TOKEN }) };
    const leitura = await GET(new Request(`http://localhost/api/provas/links/${TOKEN}`), contexto);
    const entrega = await POST(new Request(`http://localhost/api/provas/links/${TOKEN}`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ respostas: [{ id: "q1", key: "B" }] }),
    }), contexto);
    expect(leitura.status).toBe(200);
    expect(entrega.status).toBe(503);
    expect((await entrega.json()).error.code).toBe("MANUTENCAO");
    expect(confirmarEdicao).not.toHaveBeenCalled();
  });

  it("recusa entrega se a manutenção começa antes da gravação na fila", async () => {
    const aula = chatComLink(link());
    const confirmarEdicao = vi.fn();
    diarioAtual.mockResolvedValue({ acharLinkProva: () => ({ chat: aula, link: aula.provaLinks![0] }), confirmarEdicao });
    freioManutencaoPublica.mockResolvedValueOnce(null).mockResolvedValueOnce(
      Response.json({ error: { code: "MANUTENCAO", message: "Em manutenção." } }, { status: 503 }),
    );
    const resposta = await POST(new Request(`http://localhost/api/provas/links/${TOKEN}`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ respostas: [{ id: "q1", key: "B" }] }),
    }), { params: Promise.resolve({ token: TOKEN }) });
    expect(resposta.status).toBe(503);
    expect(confirmarEdicao).not.toHaveBeenCalled();
    expect(aula.provaLinks![0]!.tentativas).toHaveLength(0);
  });
  afterEach(() => vi.useRealTimers());

  it("token podre é 404", async () => {
    const resposta = await GET(new Request("http://localhost/api/provas/links/curto"), {
      params: Promise.resolve({ token: "curto<script>" }),
    });
    expect(resposta.status).toBe(404);
    expect(diarioAtual).not.toHaveBeenCalled();
  });

  it("GET não leva gabarito", async () => {
    const aula = chatComLink(link());
    diarioAtual.mockResolvedValue({ acharLinkProva: () => ({ chat: aula, link: aula.provaLinks![0] }) });
    const resposta = await GET(new Request("http://localhost/api/provas/links/" + TOKEN), {
      params: Promise.resolve({ token: TOKEN }),
    });
    const corpo = await resposta.json();
    expect(resposta.status).toBe(200);
    expect(corpo.items[0]).toEqual({
      id: "q1",
      kind: "multipla",
      stem: "2+2",
      choices: [{ key: "A", label: "3" }, { key: "B", label: "4" }],
    });
    expect(JSON.stringify(corpo)).not.toContain("Quatro");
    expect(JSON.stringify(corpo)).not.toContain('"answer"');
  });

  it("entrega corrige sem modelo e grava tentativa", async () => {
    const aula = chatComLink(link());
    diarioAtual.mockResolvedValue({
      acharLinkProva: () => ({ chat: aula, link: aula.provaLinks![0] }),
      confirmarEdicao: async () => true,
    });
    const resposta = await POST(new Request("http://localhost/api/provas/links/" + TOKEN, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ respostas: [{ id: "q1", key: "B" }] }),
    }), { params: Promise.resolve({ token: TOKEN }) });
    const corpo = await resposta.json();
    expect(resposta.status).toBe(200);
    expect(corpo.score).toBe(1);
    expect(aula.provaLinks![0]!.tentativas).toHaveLength(1);
  });

  it("entrega com questão em branco é recusada e não mostra o gabarito", async () => {
    const aula = chatComLink(link());
    const confirmarEdicao = vi.fn(async () => true);
    diarioAtual.mockResolvedValue({ acharLinkProva: () => ({ chat: aula, link: aula.provaLinks![0] }), confirmarEdicao });
    const resposta = await POST(new Request("http://localhost/api/provas/links/" + TOKEN, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ respostas: [] }),
    }), { params: Promise.resolve({ token: TOKEN }) });
    expect(resposta.status).toBe(400);
    expect(JSON.stringify(await resposta.json())).not.toContain("Quatro");
    expect(aula.provaLinks![0]!.tentativas).toHaveLength(0);
    expect(confirmarEdicao).not.toHaveBeenCalled();
  });

  it("revogado some", async () => {
    diarioAtual.mockResolvedValue({ acharLinkProva: () => null });
    const resposta = await GET(new Request("http://localhost/api/provas/links/" + TOKEN), {
      params: Promise.resolve({ token: TOKEN }),
    });
    expect(resposta.status).toBe(404);
  });

  it("GET não publica prova vencida mesmo se o diário devolver o link", async () => {
    const aula = chatComLink(link({ expiraEm: "2026-10-22T12:00:00.000Z" }));
    diarioAtual.mockResolvedValue({ acharLinkProva: () => ({ chat: aula, link: aula.provaLinks![0] }) });
    const resposta = await GET(new Request("http://localhost/api/provas/links/" + TOKEN), {
      params: Promise.resolve({ token: TOKEN }),
    });
    expect(resposta.status).toBe(404);
  });

  it("POST revalida o prazo depois da trava e não grava tentativa", async () => {
    const aula = chatComLink(link({ expiraEm: "2026-10-22T12:00:01.000Z" }));
    let chamadas = 0;
    const confirmarEdicao = vi.fn();
    diarioAtual.mockImplementation(async () => ({
      acharLinkProva: () => {
        chamadas += 1;
        if (chamadas === 2) vi.setSystemTime(new Date("2026-10-22T12:00:01.000Z"));
        return { chat: aula, link: aula.provaLinks![0] };
      },
      confirmarEdicao,
    }));
    const resposta = await POST(new Request("http://localhost/api/provas/links/" + TOKEN, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ respostas: [{ id: "q1", key: "B" }] }),
    }), { params: Promise.resolve({ token: TOKEN }) });
    expect(resposta.status).toBe(404);
    expect(aula.provaLinks![0]!.tentativas).toHaveLength(0);
    expect(confirmarEdicao).not.toHaveBeenCalled();
  });
});
