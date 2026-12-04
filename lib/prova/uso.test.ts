import { describe, expect, it } from "vitest";
import { mostraCorrecaoNaFolha, mostraEntregaNaFolha, mostraResponderNaFolha, mostraTurmaNaFolha } from "./uso";

describe("uso da folha", () => {
  it("para aplicar some gabarito, entrega e resposta; fica turma", () => {
    expect(mostraCorrecaoNaFolha("aplicar", false, true)).toBe(false);
    expect(mostraEntregaNaFolha("aplicar", false, false)).toBe(false);
    expect(mostraResponderNaFolha("aplicar", false)).toBe(false);
    expect(mostraTurmaNaFolha("aplicar", false)).toBe(true);
  });

  it("para mim deixa responder e ver a correção da própria prova", () => {
    expect(mostraCorrecaoNaFolha("mim", false, true)).toBe(true);
    expect(mostraEntregaNaFolha("mim", false, false)).toBe(true);
    expect(mostraResponderNaFolha("mim", false)).toBe(true);
    expect(mostraTurmaNaFolha("mim", false)).toBe(false);
  });

  it("folha pública é sempre de quem faz", () => {
    expect(mostraTurmaNaFolha("aplicar", true)).toBe(false);
    expect(mostraResponderNaFolha("aplicar", true)).toBe(true);
    expect(mostraCorrecaoNaFolha("aplicar", true, true)).toBe(true);
  });
});
