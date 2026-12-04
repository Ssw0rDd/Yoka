import { beforeEach, describe, expect, it, vi } from "vitest";

const abrirChat = vi.hoisted(() => vi.fn());
const gerarFolhaPdf = vi.hoisted(() => vi.fn());
const permitir = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/chat", () => ({ abrirChat }));
vi.mock("@/lib/prova/pdf", () => ({ gerarFolhaPdf }));
vi.mock("@/lib/limite", () => ({ permitir }));

import { GET } from "./route";

const contexto = { params: Promise.resolve({ id: "c1", provaId: "p1" }) };

describe("download da prova do dono", () => {
  beforeEach(() => {
    abrirChat.mockReset();
    gerarFolhaPdf.mockReset();
    permitir.mockReset();
    permitir.mockReturnValue(true);
  });

  it("limita geração repetida para a mesma conta", async () => {
    abrirChat.mockResolvedValue({ ok: true, userId: "u1", chat: {
      provas: [{ id: "p1", items: [{ id: "q1" }] }],
    } });
    permitir.mockReturnValue(false);
    const resposta = await GET(new Request("http://localhost/api/chats/c1/provas/p1/pdf"), contexto);
    expect(resposta.status).toBe(429);
    expect(permitir).toHaveBeenCalledWith("prova-pdf-u1", 10);
    expect(gerarFolhaPdf).not.toHaveBeenCalled();
  });

  it("recusa quem não tem sessão ou posse", async () => {
    abrirChat.mockResolvedValue({ ok: false, resposta: new Response(null, { status: 404 }) });
    const resposta = await GET(new Request("http://localhost/api/chats/c1/provas/p1/pdf"), contexto);
    expect(resposta.status).toBe(404);
    expect(gerarFolhaPdf).not.toHaveBeenCalled();
  });

  it("entrega arquivo PDF usando somente as questões públicas", async () => {
    const questoes = [{ id: "q1", kind: "multipla", stem: "2 + 2?", choices: [{ key: "A", label: "4" }] }];
    abrirChat.mockResolvedValue({ ok: true, userId: "u1", chat: {
      title: "Matemática",
      exam: { items: [{ ...questoes[0], answer: "A", why: "Quatro." }] },
      provas: [{ id: "p1", createdAt: "2026-10-20T12:00:00.000Z", items: questoes }],
    } });
    gerarFolhaPdf.mockResolvedValue(new TextEncoder().encode("%PDF-arquivo"));

    const resposta = await GET(new Request("http://localhost/api/chats/c1/provas/p1/pdf"), contexto);

    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("content-type")).toBe("application/pdf");
    expect(resposta.headers.get("content-disposition")).toMatch(/^attachment; filename="prova-yoka-p1\.pdf"$/);
    expect(gerarFolhaPdf).toHaveBeenCalledWith({ titulo: "Matemática", criadaEm: "2026-10-20T12:00:00.000Z", questoes });
    expect(await resposta.text()).toBe("%PDF-arquivo");
  });
});
