import { describe, expect, it } from "vitest";
import { recursosDoTurno } from "./recursos";
import type { Linha } from "./types";

const fala = (text: string) => ({ type: "fala" as const, text });
const comAula: Linha[] = [
  { role: "aluno", text: "Explique a pressão de um gás" },
  { role: "tutor", text: "A pressão vem dos choques das partículas na parede." },
];
const comPlayground: Linha[] = [
  { role: "aluno", text: "Explique a pressão de um gás" },
  { role: "tutor", text: "A pressão vem dos choques.", playground: "Partículas e pressão" },
];

describe("freio de playground e figura", () => {
  it("pedido de estudo novo pode ter os dois", () => {
    expect(recursosDoTurno({ recent: [] }, fala("Como funciona a fotossíntese nas folhas?"), "Como funciona a fotossíntese nas folhas?"))
      .toEqual({ playground: true, figura: true });
    expect(recursosDoTurno({ recent: [] }, fala("fotossíntese"), "fotossíntese")).toEqual({ playground: true, figura: true });
  });

  it("preferência da conta desligada vence tudo, até pedido explícito", () => {
    expect(recursosDoTurno({ recent: [], exemplos: false, figuras: false }, fala("faz uma simulação de dado"), "faz uma simulação de dado"))
      .toEqual({ playground: false, figura: false });
    expect(recursosDoTurno({ recent: [], exemplos: false }, fala("Como uma onda se propaga na corda?"), "Como uma onda se propaga na corda?"))
      .toEqual({ playground: false, figura: true });
  });

  it("cumprimento, agradecimento e confirmação não ganham exemplo", () => {
    for (const texto of ["oi", "Olá!", "obrigado", "valeu, ficou claro agora", "ok", "Bom dia, tudo bem?", "entendi"]) {
      expect(recursosDoTurno({ recent: [] }, fala(texto), texto)).toEqual({ playground: false, figura: false });
    }
  });

  it("continuação curta da aula anterior não ganha exemplo novo", () => {
    for (const texto of ["por quê?", "e depois?", "não entendi"]) {
      expect(recursosDoTurno({ recent: comAula }, fala(texto), texto)).toEqual({ playground: false, figura: false });
    }
  });

  it("não repete playground logo depois de outro, salvo pedido explícito", () => {
    const texto = "E o que acontece se a temperatura dobrar?";
    expect(recursosDoTurno({ recent: comPlayground }, fala(texto), texto)).toEqual({ playground: false, figura: true });
    const pedido = "quero mexer numa simulação com temperatura";
    expect(recursosDoTurno({ recent: comPlayground }, fala(pedido), pedido)).toEqual({ playground: true, figura: true });
    const figura: Linha[] = [{ role: "aluno", text: "átomo" }, { role: "tutor", text: "O átomo…", figura: true }];
    expect(recursosDoTurno({ recent: figura }, fala(texto), texto)).toEqual({ playground: true, figura: false });
    expect(recursosDoTurno({ recent: figura }, fala("desenha o elétron"), "desenha o elétron")).toEqual({ playground: true, figura: true });
  });

  it("escolha de opção é a primeira aula: sem freio de tamanho", () => {
    expect(recursosDoTurno({ recent: comAula }, { type: "escolha", key: "A", label: "Do início" }, "Escolhi A: Do início"))
      .toEqual({ playground: true, figura: true });
  });

  it("voz e ferramentas nunca levam playground nem figura", () => {
    expect(recursosDoTurno({ recent: [] }, { type: "voz", text: "explica a onda" }, "explica a onda")).toEqual({ playground: false, figura: false });
    expect(recursosDoTurno({ recent: [] }, { type: "prova" }, "")).toEqual({ playground: false, figura: false });
  });
});

describe("freio: playground só onde mexer ensina", () => {
  it("pergunta de fato ou definição não ganha playground; figura ainda pode", () => {
    for (const texto of ["O que é fotossíntese?", "Quem foi Dom Pedro II?", "Quando começou a Revolução Francesa?", "Qual é a capital da Austrália?", "o que significa entropia"]) {
      expect(recursosDoTurno({ recent: [] }, fala(texto), texto), texto).toEqual({ playground: false, figura: true });
    }
    // Pedido explícito ainda vence.
    const pedido = "O que é uma onda? Quero mexer numa simulação";
    expect(recursosDoTurno({ recent: [] }, fala(pedido), pedido).playground).toBe(true);
    // Pergunta de relação continua podendo ter playground.
    const relacao = "Como a pressão muda quando a temperatura sobe?";
    expect(recursosDoTurno({ recent: [] }, fala(relacao), relacao).playground).toBe(true);
  });

  it("matéria de texto ou de tempo não ganha playground sem pedido", () => {
    const memoria = { subject: "História", level: "", goal: "", summary: "", strengths: [], gaps: [] };
    const texto = "Por que a monarquia caiu no Brasil em 1889?";
    expect(recursosDoTurno({ recent: [], memory: memoria }, fala(texto), texto)).toEqual({ playground: false, figura: true });
    const pedido = "faz uma simulação da linha do tempo";
    expect(recursosDoTurno({ recent: [], memory: memoria }, fala(pedido), pedido).playground).toBe(true);
    const fisica = { ...memoria, subject: "Física" };
    expect(recursosDoTurno({ recent: [], memory: fisica }, fala("Como a velocidade muda numa queda livre?"), "Como a velocidade muda numa queda livre?").playground).toBe(true);
  });

  it("um playground segura as duas respostas seguintes do tutor", () => {
    const doisAtras: Linha[] = [
      ...comPlayground,
      { role: "aluno", text: "e se dobrar o volume?" },
      { role: "tutor", text: "A pressão cai pela metade." },
    ];
    const texto = "E o que acontece com a densidade do gás?";
    expect(recursosDoTurno({ recent: doisAtras }, fala(texto), texto).playground).toBe(false);
    const tresAtras: Linha[] = [...doisAtras, { role: "aluno", text: "e a densidade?" }, { role: "tutor", text: "Ela sobe." }];
    expect(recursosDoTurno({ recent: tresAtras }, fala(texto), texto).playground).toBe(true);
  });
});
