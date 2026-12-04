import { describe, expect, it } from "vitest";
import { corDoFundo, ehCercaDePratica, lerInline, lerMarkdown, lerPratica, semRespostaDePratica, trocarPraticas } from "./markdown";

const PRATICA = [
  "Agora é sua vez.",
  "```pratica",
  "pergunta: Em x^2 - 7x + 10 = 0, quanto vale Δ?",
  "resposta: 9",
  "dica: Δ = b^2 - 4ac, com a = 1, b = -7 e c = 10.",
  "explicacao: Δ = 49 - 40 = 9. Como Δ > 0, há duas raízes reais.",
  "```",
  "Depois",
].join("\n");

describe("cerca ```pratica", () => {
  it("vira bloco de prática com pergunta, resposta, dica e explicação", () => {
    const blocos = lerMarkdown(PRATICA);
    expect(blocos).toEqual([
      { tipo: "p", linhas: ["Agora é sua vez."] },
      {
        tipo: "pratica",
        pergunta: "Em x^2 - 7x + 10 = 0, quanto vale Δ?",
        resposta: "9",
        dica: "Δ = b^2 - 4ac, com a = 1, b = -7 e c = 10.",
        explicacao: "Δ = 49 - 40 = 9. Como Δ > 0, há duas raízes reais.",
      },
      { tipo: "p", linhas: ["Depois"] },
    ]);
  });

  it("chaves sem diferença de caixa e acento; linha sem chave continua o valor", () => {
    const bloco = lerPratica("Pergunta: Quanto é 2 + 2?\nRESPOSTA: 4\nExplicação: Junte 2 com 2.\nDá 4.\nDica: conte nos dedos");
    expect(bloco).toEqual({
      tipo: "pratica",
      pergunta: "Quanto é 2 + 2?",
      resposta: "4",
      dica: "conte nos dedos",
      explicacao: "Junte 2 com 2.\nDá 4.",
    });
    expect(lerPratica("pergunta: Quanto é 1 + 1?\nresposta: 2")).toEqual({ tipo: "pratica", pergunta: "Quanto é 1 + 1?", resposta: "2" });
    expect(ehCercaDePratica("Prática")).toBe(true);
    expect(ehCercaDePratica("pratica ")).toBe(true);
    expect(ehCercaDePratica("praticas")).toBe(false);
    const comAcento = lerMarkdown("```prática\npergunta: P?\nresposta: R\n```");
    expect(comAcento[0]?.tipo).toBe("pratica");
  });

  it("chave desconhecida é ignorada e a explicação pode ter sinal de dois-pontos", () => {
    const bloco = lerPratica("pergunta: Quanto vale Δ?\nnivel: facil\nresposta: 9\nexplicacao: passo 1: b^2 = 49\nΔ: 49 - 40 = 9");
    expect(bloco?.resposta).toBe("9");
    expect(bloco?.explicacao).toBe("passo 1: b^2 = 49\nΔ: 49 - 40 = 9");
  });

  it("limita o tamanho de cada campo", () => {
    const bloco = lerPratica(`pergunta: ${"p".repeat(500)}\nresposta: ${"r".repeat(500)}\ndica: ${"d".repeat(900)}\nexplicacao: ${"e".repeat(900)}`)!;
    expect(bloco.pergunta).toHaveLength(300);
    expect(bloco.resposta).toHaveLength(120);
    expect(bloco.dica).toHaveLength(400);
    expect(bloco.explicacao).toHaveLength(400);
  });

  it("sem pergunta ou sem resposta, fica como código comum", () => {
    expect(lerMarkdown("```pratica\npergunta: Quanto vale Δ?\n```")).toEqual([
      { tipo: "codigo", linguagem: "pratica", texto: "pergunta: Quanto vale Δ?" },
    ]);
    expect(lerMarkdown("```pratica\nresposta: 9\n```")[0]).toEqual({ tipo: "codigo", linguagem: "pratica", texto: "resposta: 9" });
    expect(lerPratica("")).toBeNull();
  });

  it("chegando aos pedaços: aviso aberto, sem o miolo que traz a resposta", () => {
    const parcial = "Sua vez:\n```pratica\npergunta: Quanto vale Δ?\nresposta: 9\ndica: use b^2";
    const blocos = lerMarkdown(parcial);
    expect(blocos.at(-1)).toEqual({ tipo: "codigo", linguagem: "pratica", texto: "", aberto: true });
    expect(JSON.stringify(blocos)).not.toContain("9");
    expect(lerMarkdown("```Prática\n").at(-1)).toEqual({ tipo: "codigo", linguagem: "pratica", texto: "", aberto: true });
    // Outras cercas abertas seguem mostrando o que já chegou.
    expect(lerMarkdown("```conta\n2 + 2").at(-1)).toEqual({ tipo: "codigo", linguagem: "conta", texto: "2 + 2", aberto: true });
  });

  it("texto derivado fica só com a pergunta, fechada ou chegando", () => {
    expect(semRespostaDePratica(PRATICA)).toBe("Agora é sua vez.\nEm x^2 - 7x + 10 = 0, quanto vale Δ?\nDepois");
    expect(semRespostaDePratica("Vez:\n```pratica\npergunta: Quanto?\nresposta: 42")).toBe("Vez:\nQuanto?");
    expect(semRespostaDePratica("Vez:\n```pratica\nresposta: 42\n```\nFim")).toBe("Vez:\n\nFim");
    expect(semRespostaDePratica("Sem prática ```conta\n1\n```")).toBe("Sem prática ```conta\n1\n```");
    expect(trocarPraticas(PRATICA, (p) => `[${p?.resposta}]`)).toBe("Agora é sua vez.\n[9]\nDepois");
    const duas = `${PRATICA}\n${PRATICA}`;
    expect(semRespostaDePratica(duas)).not.toContain("resposta");
  });
});

describe("markdown da aula", () => {
  it("cerca de código vira bloco, com a linguagem de rótulo", () => {
    const blocos = lerMarkdown("Antes\n```rust\nfn main() {\n    let x = 5;\n}\n```\nDepois");
    expect(blocos[1]).toEqual({ tipo: "codigo", linguagem: "rust", texto: "fn main() {\n    let x = 5;\n}" });
  });

  it("fração entre parênteses no meio da frase", () => {
    expect(lerInline("A média (a+b)/(c+d) cai.")).toEqual([
      { tipo: "texto", texto: "A média " },
      { tipo: "fracao", num: "a+b", den: "c+d" },
      { tipo: "texto", texto: " cai." },
    ]);
    expect(lerInline("veja (a+b)/c+d) aqui").some((pedaco) => pedaco.tipo === "fracao")).toBe(false);
  });

  it("fração e fundo são desenho, não HTML", () => {
    expect(lerInline("(a+b)/(c+d)")).toEqual([{ tipo: "fracao", num: "a+b", den: "c+d" }]);
    expect(lerInline("x^2")[0]).toEqual({ tipo: "potencia", base: "x", expoente: "2" });
    expect(lerInline("a {{x}/{y}} b")).toEqual([
      { tipo: "texto", texto: "a " },
      { tipo: "fracao", num: "x", den: "y" },
      { tipo: "texto", texto: " b" },
    ]);
    const fundo = lerMarkdown("```fundo rosa\nOlhe {{a}/{b}}\n```");
    expect(fundo[0]).toEqual({ tipo: "codigo", linguagem: "fundo rosa", texto: "Olhe {{a}/{b}}" });
    expect(corDoFundo("fundo rosa")).toBe("rosa");
    expect(corDoFundo("fundo javascript")).toBeNull();
  });

  it("cerca conta guarda o texto da conta, sem virar HTML", () => {
    const blocos = lerMarkdown("A raiz:\n```conta\nf(x) = x² - 4x + 3\nx = 1 ou x = 3\n```");
    expect(blocos[1]).toEqual({ tipo: "codigo", linguagem: "conta", texto: "f(x) = x² - 4x + 3\nx = 1 ou x = 3" });
  });

  it("HTML da resposta continua texto, sem virar marca", () => {
    const blocos = lerMarkdown('Cuidado <script>alert(1)</script> e <img src=x onerror="alert(1)">');
    expect(blocos).toEqual([
      { tipo: "p", linhas: ['Cuidado <script>alert(1)</script> e <img src=x onerror="alert(1)">'] },
    ]);
    expect(JSON.stringify(blocos)).not.toContain('"tipo":"html"');
  });

  it("URLs, palavras e código literal não viram frações", () => {
    expect(lerInline("Use e / ou, veja https://exemplo.com e `\\frac{x}{y}`.")).toEqual([
      { tipo: "texto", texto: "Use e / ou, veja https://exemplo.com e " },
      { tipo: "codigo", texto: "\\frac{x}{y}" },
      { tipo: "texto", texto: "." },
    ]);
  });
});
