import { describe, expect, it } from "vitest";
import { emailProntoParaSenha, nomeProntoParaEmail } from "./acesso";

describe("passos do acesso", () => {
  it("só mostra a senha depois de um e-mail válido", () => {
    expect(emailProntoParaSenha("")).toBe(false);
    expect(emailProntoParaSenha("ana")).toBe(false);
    expect(emailProntoParaSenha("ana@exemplo.com")).toBe(true);
  });

  it("no criar, o e-mail espera um nome de pelo menos duas letras", () => {
    expect(nomeProntoParaEmail("")).toBe(false);
    expect(nomeProntoParaEmail("A")).toBe(false);
    expect(nomeProntoParaEmail("Ana")).toBe(true);
  });
});
