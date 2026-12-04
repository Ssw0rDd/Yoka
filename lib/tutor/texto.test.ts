import { describe, expect, it } from "vitest";
import { lerJson, paraFala } from "./texto";
import { semExpressoes } from "@/lib/voz/expressao";

describe("lerJson", () => {
  it("lê JSON embrulhado em cerca de código", () => {
    expect(lerJson('```json\n{"mode":"explicar"}\n```')).toEqual({ mode: "explicar" });
  });

  it("lê JSON com texto antes e depois", () => {
    expect(lerJson('Aqui está:\n{"a":1}\nPronto.')).toEqual({ a: 1 });
  });

  it("conserta quebra de linha crua dentro de string", () => {
    expect(lerJson('{"explanation":"linha um\nlinha dois"}')).toEqual({
      explanation: "linha um\nlinha dois",
    });
  });

  it("falha com trecho do bruto quando não há objeto", () => {
    expect(() => lerJson("sem json aqui")).toThrow(/sem objeto/);
  });
});

describe("paraFala", () => {
  it("lê fração e potência como se fala, e tira o que não se lê", () => {
    expect(paraFala("**{{3}/{4}}** é x^2. Veja https://exemplo.com")).toBe("3 dividido por 4 é x ao quadrado. Veja.");
    expect(paraFala("10^3 e y^-2")).toBe("10 ao cubo e y elevado a -2.");
  });

  it("da prática, a voz lê só a pergunta, nunca a resposta nem a explicação", () => {
    const texto = "Agora você.\n```pratica\npergunta: Em x^2 - 7x + 10 = 0, quanto vale Δ?\nresposta: 9\ndica: use b^2 - 4ac\nexplicacao: 49 - 40 = 9\n```";
    const falado = paraFala(texto);
    expect(falado).toBe("Agora você. Em x ao quadrado - 7x + 10 = 0, quanto vale Δ?");
    expect(falado).not.toMatch(/9|resposta|dica|explica/);
    expect(paraFala("Vez:\n```pratica\npergunta: Quanto?\nresposta: 42")).toBe("Vez: Quanto?");
  });

  it("lê uma lista como frases, sem o marcador", () => {
    expect(paraFala("- a célula\n- o núcleo")).toBe("a célula. o núcleo.");
    expect(paraFala("1. Aqueça a água\n2. Misture.")).toBe("Aqueça a água. Misture.");
  });
});

describe("paraFala com marcas de expressão", () => {
  it("mantém as marcas da voz e tira cor, marca de provedor e qualquer outra", () => {
    expect(paraFala("[sussurro] Olha o [enfase]segredo[/enfase]. [whisper] [roxo]Delta[/roxo] decide."))
      .toBe("[sussurro] Olha o [enfase]segredo[/enfase]. Delta decide.");
    expect(paraFala("[animada] Isso! [vermelho]Cuidado[/vermelho] com o sinal.")).toBe("[animada] Isso! Cuidado com o sinal.");
  });

  it("o teto de 600 conta só o que se ouve e não parte uma marca ao meio", () => {
    const frase = "Esta frase tem exatamente sessenta caracteres para o teste. ";
    const longa = `[calma] ${"[enfase]palavra[/enfase] ".repeat(3)}${frase.repeat(12)}`;
    const falado = paraFala(longa);
    expect(semExpressoes(falado).length).toBeLessThanOrEqual(600);
    expect(semExpressoes(falado).length).toBeGreaterThan(560);
    expect(falado.startsWith("[calma] [enfase]palavra[/enfase]")).toBe(true);
    // Toda marca que sobrou está inteira e toda ênfase aberta foi fechada.
    expect(falado.replace(/\[\/?enfase\]|\[(?:sussurro|animada|calma|curiosa|risinho)\]/g, "")).not.toMatch(/[[\]]/);
    expect((falado.match(/\[enfase\]/g) ?? []).length).toBe((falado.match(/\[\/enfase\]/g) ?? []).length);
  });

  it("ênfase cortada no teto vira texto comum e tom no fim some", () => {
    const antes = "a".repeat(590);
    const falado = paraFala(`${antes} [enfase]palavra muito comprida aqui[/enfase] [curiosa]`);
    expect(falado).not.toContain("[enfase]");
    expect(falado).not.toContain("[curiosa]");
    expect(semExpressoes(falado).length).toBeLessThanOrEqual(600);
  });
});

describe("lerJson com respostas de modelos gratuitos", () => {
  it("ignora o raciocínio <think> mesmo quando ele tem chaves", () => {
    expect(lerJson('<think>o formato é {"mode":"?"} e vou explicar</think>\n{"mode":"explicar"}')).toEqual({ mode: "explicar" });
  });

  it("ignora texto com chaves depois do JSON", () => {
    expect(lerJson('{"a":1}\n\nObservação: use {x} quando precisar.')).toEqual({ a: 1 });
    expect(lerJson('Formato {resumido}: {"a":{"b":[1,2]}} fim')).toEqual({ a: { b: [1, 2] } });
  });

  it("conserta vírgula sobrando e tab cru dentro de string", () => {
    expect(lerJson('{"cards":[{"frente":"a","verso":"b"},],}')).toEqual({ cards: [{ frente: "a", verso: "b" }] });
    expect(lerJson('{"explanation":"a\tb"}')).toEqual({ explanation: "a\tb" });
  });

  it("não confunde chave dentro de string com o fim do objeto", () => {
    expect(lerJson('{"explanation":"Fração {{3}/{4}} e conjunto {1, 2}","x":"}"}')).toEqual({
      explanation: "Fração {{3}/{4}} e conjunto {1, 2}",
      x: "}",
    });
  });

  it("JSON cortado no meio não vira resposta", () => {
    expect(() => lerJson('{"explanation":"A fotossíntese transforma luz em')).toThrow(/json/);
  });
});
