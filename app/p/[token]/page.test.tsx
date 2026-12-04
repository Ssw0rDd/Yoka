import { afterEach, describe, expect, it, vi } from "vitest";
import { hashDoToken } from "@/lib/prova/token";

const diarioAtual = vi.hoisted(() => vi.fn());
vi.mock("@/lib/diario/arquivo", () => ({ diarioAtual }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("notFound"); } }));

import PaginaProva from "./page";

const token = "abcdefghijklmnopqrstuvwx";

describe("página da prova compartilhada", () => {
  afterEach(() => vi.useRealTimers());

  it("recusa no vencimento mesmo se o diário devolver o link", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-21T12:00:00.000Z"));
    diarioAtual.mockResolvedValue({ acharLinkProva: () => ({
      chat: { memory: { subject: "Álgebra" }, provas: [] },
      link: {
        provaId: "p1", hash: hashDoToken(token), criadoEm: "2026-10-20T12:00:00.000Z",
        expiraEm: "2026-10-21T12:00:00.000Z", revogado: false, teto: 80,
        gabarito: [{ id: "q1", kind: "multipla", stem: "2+2", choices: [], answer: "B", why: "Quatro." }],
        tentativas: [],
      },
    }) });
    await expect(PaginaProva({ params: Promise.resolve({ token }) })).rejects.toThrow("notFound");
  });
});
