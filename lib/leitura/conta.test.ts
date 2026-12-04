import { describe, expect, it } from "vitest";
import { avaliar, formatarNumero } from "./conta";

function valor(expressao: string): number {
  const resultado = avaliar(expressao);
  if (!resultado.ok) throw new Error(`${expressao}: ${resultado.erro}`);
  return resultado.valor;
}

function erro(expressao: string): string {
  const resultado = avaliar(expressao);
  if (resultado.ok) throw new Error(`${expressao} deveria falhar e deu ${resultado.valor}`);
  return resultado.erro;
}

describe("avaliar", () => {
  it("faz as quatro operações com precedência", () => {
    expect(valor("2 + 3 * 4")).toBe(14);
    expect(valor("(2 + 3) * 4")).toBe(20);
    expect(valor("10 - 4 - 3")).toBe(3);
    expect(valor("12 / 3 / 2")).toBe(2);
    expect(valor("7")).toBe(7);
    expect(valor("  49 - 40 ")).toBe(9);
  });

  it("lê decimal com vírgula ou ponto", () => {
    expect(valor("2,5 + 0.5")).toBe(3);
    expect(valor(",5 * 4")).toBe(2);
    expect(valor("1,25")).toBe(1.25);
  });

  it("potência à direita e menos unário", () => {
    expect(valor("2^3^2")).toBe(512);
    expect(valor("-2^2")).toBe(-4);
    expect(valor("(-2)^2")).toBe(4);
    expect(valor("2^-1")).toBe(0.5);
    expect(valor("--3")).toBe(3);
    expect(valor("-(-7)^2 - 4*1*10")).toBe(-89);
    expect(valor("(-7)^2 - 4*1*10")).toBe(9);
    expect(valor("3²")).toBe(9);
    expect(valor("2³")).toBe(8);
  });

  it("multiplicação colada", () => {
    expect(valor("2(3)")).toBe(6);
    expect(valor("(1+2)(3+4)")).toBe(21);
    expect(valor("2pi")).toBeCloseTo(2 * Math.PI, 12);
    expect(valor("3sqrt(4)")).toBe(6);
    expect(valor("2√9")).toBe(6);
    expect(valor("2(3)^2")).toBe(18);
  });

  it("aceita os sinais que se escrevem à mão", () => {
    expect(valor("3 × 4")).toBe(12);
    expect(valor("3 · 4")).toBe(12);
    expect(valor("12 ÷ 4")).toBe(3);
    expect(valor("12 : 4")).toBe(3);
    expect(valor("10 − 3")).toBe(7);
    expect(valor("2x3")).toBe(6);
    expect(valor("[2 + 1] * 2")).toBe(6);
  });

  it("raiz, porcentagem, funções e constantes", () => {
    expect(valor("√9")).toBe(3);
    expect(valor("√(16)")).toBe(4);
    expect(valor("√16 + 1")).toBe(5);
    expect(valor("50%")).toBe(0.5);
    expect(valor("200 * 10%")).toBe(20);
    expect(valor("sqrt(2)^2")).toBeCloseTo(2, 12);
    expect(valor("raiz(81)")).toBe(9);
    expect(valor("raíz(81)")).toBe(9);
    expect(valor("sin(pi/2)")).toBeCloseTo(1, 12);
    expect(valor("sen(0)")).toBe(0);
    expect(valor("cos(π)")).toBeCloseTo(-1, 12);
    expect(valor("tan(0)")).toBe(0);
    expect(valor("tg(pi/4)")).toBeCloseTo(1, 12);
    expect(valor("log(1000)")).toBeCloseTo(3, 12);
    expect(valor("ln(e)")).toBeCloseTo(1, 12);
    expect(valor("abs(-3)")).toBe(3);
    expect(valor("exp(0)")).toBe(1);
    expect(valor("e")).toBeCloseTo(Math.E, 12);
    expect(valor("PI")).toBeCloseTo(Math.PI, 12);
    expect(valor("sen 0")).toBe(0);
  });

  it("explica o erro em português curto", () => {
    expect(erro("(2 + 3")).toBe("Parêntese sem fechar");
    expect(erro("2 + 3)")).toBe("Parêntese sem abrir");
    expect(erro("1/0")).toBe("Divisão por zero");
    expect(erro("5 / (2 - 2)")).toBe("Divisão por zero");
    expect(erro("2 +")).toBe("Expressão incompleta");
    expect(erro("2 * * 3")).toBe("Expressão incompleta");
    expect(erro("sqrt")).toBe("Expressão incompleta");
    expect(erro("")).toBe("Expressão vazia");
    expect(erro("   ")).toBe("Expressão vazia");
    expect(erro("()")).toBe("Parênteses vazios");
    expect(erro("2 3")).toBe("Falta um sinal entre os números");
    expect(erro("1.2.3")).toBe("Número mal escrito");
    expect(erro("2 & 3")).toBe("Símbolo desconhecido: &");
    expect(erro("foo(2)")).toBe("Nome desconhecido: foo");
    expect(erro("√-4")).toBe("Raiz de número negativo");
    expect(erro("log(0)")).toBe("Logaritmo só de número positivo");
    expect(erro("10^400")).toBe("Número grande demais");
  });

  it("limita tamanho e profundidade", () => {
    expect(erro("1+".repeat(100) + "1")).toBe("Conta longa demais");
    expect(erro("(".repeat(60) + "1" + ")".repeat(60))).toBe("Conta aninhada demais");
    expect(erro("-".repeat(80) + "1")).toBe("Conta aninhada demais");
    expect(erro("2^".repeat(60) + "1")).toBe("Conta aninhada demais");
    expect(valor("(".repeat(20) + "1" + ")".repeat(20))).toBe(1);
  });

  it("não executa código: texto de programa é só erro", () => {
    expect(avaliar("alert(1)").ok).toBe(false);
    expect(avaliar("constructor").ok).toBe(false);
    expect(avaliar("__proto__").ok).toBe(false);
    expect(avaliar("process.exit()").ok).toBe(false);
    expect(avaliar(undefined as unknown as string).ok).toBe(false);
  });

  it("zero negativo vira zero", () => {
    expect(Object.is(valor("-0"), 0)).toBe(true);
  });
});

describe("formatarNumero", () => {
  it("vírgula decimal e até 10 algarismos significativos", () => {
    expect(formatarNumero(2.5)).toBe("2,5");
    expect(formatarNumero(0.1 + 0.2)).toBe("0,3");
    expect(formatarNumero(1 / 3)).toBe("0,3333333333");
    expect(formatarNumero(-1.5)).toBe("-1,5");
    expect(formatarNumero(Math.PI)).toBe("3,141592654");
    expect(formatarNumero(0)).toBe("0");
    expect(formatarNumero(-0)).toBe("0");
  });

  it("sem separador de milhar nem expoente na faixa normal", () => {
    expect(formatarNumero(1234567)).toBe("1234567");
    expect(formatarNumero(123456789012)).toBe("123456789000");
    expect(formatarNumero(0.000123)).toBe("0,000123");
  });

  it("expoente só para números muito grandes ou muito pequenos", () => {
    expect(formatarNumero(1.5e20)).toBe("1,5 × 10^20");
    expect(formatarNumero(-2e-12)).toBe("-2 × 10^-12");
    expect(formatarNumero(Number.NaN)).toBe("indefinido");
    expect(formatarNumero(Number.POSITIVE_INFINITY)).toBe("infinito");
  });

  it("o resultado formatado volta para a calculadora", () => {
    for (const numero of [2.5, -1.25, 1 / 3, 1234567]) {
      expect(valor(formatarNumero(numero))).toBeCloseTo(numero, 9);
    }
  });
});
