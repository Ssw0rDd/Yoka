import { describe, expect, it } from "vitest";
import { atalhoDoCartao, deveVirar, proximoVirado, resultadoDaTecla } from "./tecla";

describe("tecla do cartão", () => {
  it("Espaço só vira quando há cartão na fila", () => {
    expect(deveVirar(" ", true)).toBe(true);
    expect(deveVirar(" ", false)).toBe(false);
    expect(deveVirar("1", true)).toBe(false);
    expect(deveVirar("2", true)).toBe(false);
    expect(deveVirar("Enter", true)).toBe(false);
  });

  it("Espaço inverte frente e verso; 1 e 2 não viram", () => {
    expect(proximoVirado(false, " ")).toBe(true);
    expect(proximoVirado(true, " ")).toBe(false);
    expect(proximoVirado(false, "1")).toBe(false);
    expect(proximoVirado(true, "1")).toBe(true);
    expect(proximoVirado(false, "2")).toBe(false);
    expect(proximoVirado(true, "2")).toBe(true);
  });

  it("1 errei e 2 acertei só depois de virado", () => {
    expect(resultadoDaTecla("1", false)).toBe(null);
    expect(resultadoDaTecla("2", false)).toBe(null);
    expect(resultadoDaTecla("1", true)).toBe("errei");
    expect(resultadoDaTecla("2", true)).toBe("acertei");
    expect(resultadoDaTecla(" ", true)).toBe(null);
  });

  it("no botão, Espaço fica com o clique; 1 e 2 ainda marcam se o verso está visível", () => {
    expect(atalhoDoCartao(" ", true, false, true)).toEqual({ virar: false, resultado: null });
    expect(atalhoDoCartao("1", true, true, true)).toEqual({ virar: false, resultado: "errei" });
    expect(atalhoDoCartao("2", true, true, true)).toEqual({ virar: false, resultado: "acertei" });
    expect(atalhoDoCartao(" ", true, false, false)).toEqual({ virar: true, resultado: null });
    expect(atalhoDoCartao("2", true, true, false)).toEqual({ virar: false, resultado: "acertei" });
  });
});
