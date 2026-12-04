import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { gerarFolhaPdf } from "./pdf";

describe("PDF da prova", () => {
  it("gera A4 legível com acentos e divide uma folha longa em páginas", async () => {
    const bytes = await gerarFolhaPdf({
      titulo: "Fotossíntese",
      criadaEm: "2026-10-20T12:00:00.000Z",
      questoes: Array.from({ length: 8 }, (_, indice) => ({
        id: `q${indice + 1}`,
        kind: "escrita" as const,
        stem: `Explique a relação entre água, gás carbônico e luz na fotossíntese. ${"Descreva cada etapa com suas palavras. ".repeat(12)}`,
        choices: [],
      })),
    });

    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBeGreaterThan(1);
    expect(pdf.getPages().every((pagina) => Math.round(pagina.getWidth()) === 595 && Math.round(pagina.getHeight()) === 842)).toBe(true);
  });
});
