import { describe, expect, it } from "vitest";
import { nomeDeChat, nomeProvisorio, tituloOtimistaCai } from "./titulo";

describe("nome do chat", () => {
  it("encurta e tira o ponto final", () => {
    expect(nomeDeChat("  Gases nobres. ")).toBe("Gases nobres");
  });

  it("recusa a frase inteira do aluno e o nome vazio", () => {
    expect(nomeDeChat("me ensine química", "me ensine química")).toBe("");
    expect(nomeDeChat("Chat novo")).toBe("");
    expect(nomeDeChat(" ")).toBe("");
  });

  it("o nome de espera sai das palavras do assunto", () => {
    expect(nomeProvisorio("me ensine química")).toBe("Química");
    expect(nomeProvisorio("O que é fotossíntese?")).toBe("Fotossíntese");
    expect(nomeProvisorio("oi")).toBe("");
  });

  it("desfaz o nome otimista se a pergunta nem chegou a ser gravada", () => {
    expect(tituloOtimistaCai("LIMITE", "Suas 3 perguntas de hoje acabaram.")).toBe(true);
    expect(tituloOtimistaCai("BLOQUEIO", "A equipe bloqueou sua conta.")).toBe(true);
    expect(tituloOtimistaCai("BLOQUEIO", "A equipe bloqueou sua conta.", true)).toBe(false);
    expect(tituloOtimistaCai("REDE", "Sem conexão com o servidor.")).toBe(true);
    expect(tituloOtimistaCai("INTERNO", "Não consegui guardar o nome do chat.")).toBe(true);
    expect(tituloOtimistaCai("CANCELADO", "")).toBe(false);
    expect(tituloOtimistaCai("INTERNO", "Não consegui guardar a resposta.")).toBe(false);
  });
});
