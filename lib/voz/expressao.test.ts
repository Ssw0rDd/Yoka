import { describe, expect, it } from "vitest";
import { blocosDaFala, limparExpressoes, paraProvedor, partesDaLegenda, semExpressoes } from "./expressao";

describe("expressões da fala", () => {
  it("mantém só marcas conhecidas e tira marcas de provedor injetadas", () => {
    expect(limparExpressoes("[sussurro] Isso é [enfase]segredo[/enfase]. [shouts] Oi [roxo]x[/roxo]")).toBe("[sussurro] Isso é [enfase]segredo[/enfase]. Oi x");
    expect(limparExpressoes("[enfase][/enfase] nada")).toBe("nada");
  });

  it("limita a três tons por fala", () => {
    const texto = "[calma] a. [calma] b. [calma] c. [calma] d.";
    expect(limparExpressoes(texto).match(/\[calma\]/g)).toHaveLength(3);
  });

  it("traduz para Fish e ElevenLabs", () => {
    const fala = "[sussurro] Olha só. A raiz é [enfase]sete[/enfase].";
    expect(paraProvedor(fala, "fish")).toBe("[whisper] Olha só. A raiz é [emphasis] sete.");
    expect(paraProvedor(fala, "eleven")).toBe("[whispers] Olha só. A raiz é SETE.");
  });

  it("texto puro para a legenda acessível", () => {
    expect(semExpressoes("[animada] Boa! Você achou [enfase]o delta[/enfase].")).toBe("Boa! Você achou o delta.");
  });

  it("a legenda sabe o tom da frase e a ênfase de cada palavra", () => {
    const partes = partesDaLegenda("[sussurro] Bem baixinho. Agora [enfase]alto[/enfase].");
    expect(partes.map((parte) => parte.texto)).toEqual(["Bem", "baixinho.", "Agora", "alto."]);
    expect(partes[0]!.tom).toBe("sussurro");
    expect(partes[2]!.tom).toBeNull();
    expect(partes[3]!.enfase).toBe(true);
  });

  it("primeiro bloco curto, os outros juntam frases", () => {
    const blocos = blocosDaFala("Sim! O delta decide quantas raízes existem. Se for positivo, são duas. Se for zero, uma. Se for negativo, nenhuma real.");
    expect(blocos[0]).toBe("Sim! O delta decide quantas raízes existem.");
    expect(blocos.length).toBe(2);
    expect(blocos.join(" ")).toContain("nenhuma real.");
  });
});
