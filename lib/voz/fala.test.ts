import { describe, expect, it } from "vitest";
import { semExpressoes } from "./expressao";
import { falaComTeto, semMarcasDeExpressao, TETO_FALA } from "./fala";

describe("teto da fala", () => {
  it("texto curto passa inteiro, só com as marcas conhecidas", () => {
    expect(falaComTeto("[sussurro] Olha o [enfase]delta[/enfase]. [shouts] Fim.")).toBe("[sussurro] Olha o [enfase]delta[/enfase]. Fim.");
  });

  it("as marcas não contam no teto", () => {
    const texto = `[calma] ${"x".repeat(TETO_FALA - 10)} [enfase]fim[/enfase].`;
    expect(semExpressoes(texto).length).toBeLessThanOrEqual(TETO_FALA);
    expect(falaComTeto(texto)).toBe(texto);
  });

  it("corta pelo que se ouve, sem partir palavra nem marca", () => {
    const texto = `[animada] ${"palavra ".repeat(100)}[enfase]final[/enfase].`;
    const cortado = falaComTeto(texto, 50);
    expect(semExpressoes(cortado).length).toBeLessThanOrEqual(50);
    expect(cortado.startsWith("[animada] palavra")).toBe(true);
    expect(cortado).not.toMatch(/palavr$|\[[a-z/]*$/);
    expect(cortado).not.toContain("[enfase]");
  });

  it("tom solto no fim do corte some", () => {
    expect(falaComTeto(`${"a ".repeat(30)}[curiosa] ${"b ".repeat(30)}`, 60)).not.toContain("[curiosa]");
  });
});

describe("aula escrita sem marca de expressão", () => {
  it("tira só as marcas de expressão, sem mexer em cor nem em link", () => {
    expect(semMarcasDeExpressao("[animada] O **delta** é [enfase]b² − 4ac[/enfase]. [roxo]Raiz[/roxo] e [link](https://x.y)."))
      .toBe("O **delta** é b² − 4ac. [roxo]Raiz[/roxo] e [link](https://x.y).");
  });
});
