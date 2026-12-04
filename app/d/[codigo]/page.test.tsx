import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const acharSalaDesafio = vi.hoisted(() => vi.fn());
vi.mock("@/lib/diario/arquivo", () => ({ diarioAtual: async () => ({ acharSalaDesafio }) }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("404"); } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": "1.2.3.4" }) }));

import PaginaDesafio from "./page";

describe("página pública da sala", () => {
  it("não coloca outras perguntas nem gabarito no HTML inicial", async () => {
    acharSalaDesafio.mockReturnValue({ sala: {
      gabarito: [{ id: "q1", stem: "SEGREDO_ENUNCIADO", answer: "SEGREDO_RESPOSTA", why: "SEGREDO_EXPLICACAO" }],
    } });
    const pagina = await PaginaDesafio({ params: Promise.resolve({ codigo: "CDEFGH" }) });
    const html = renderToStaticMarkup(pagina);
    expect(html).toContain("Sala CDEFGH");
    expect(html).not.toContain("SEGREDO_ENUNCIADO");
    expect(html).not.toContain("SEGREDO_RESPOSTA");
    expect(html).not.toContain("SEGREDO_EXPLICACAO");
  });
});
