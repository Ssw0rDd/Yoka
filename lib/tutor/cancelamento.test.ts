import { describe, expect, it } from "vitest";
import { reverterProva, sinalComPrazo } from "./cancelamento";

describe("cancelamento do turno", () => {
  it("um sinal de fora corta antes do prazo", () => {
    const fora = new AbortController();
    const { signal, parar } = sinalComPrazo(60_000, fora.signal);
    fora.abort();
    expect(signal.aborted).toBe(true);
    parar();
  });

  it("um sinal que já acabou nasce cortado", () => {
    const fora = new AbortController();
    fora.abort();
    const { signal, parar } = sinalComPrazo(60_000, fora.signal);
    expect(signal.aborted).toBe(true);
    parar();
  });

  it("turno cancelado devolve a prova que já estava no chat", () => {
    const anterior = { id: "aberta", respostas: ["a"] };
    const chat = { exam: { id: "nova", respostas: ["b"] } };
    reverterProva(chat, anterior, true);
    expect(chat.exam).toEqual({ id: "aberta", respostas: ["a"] });
    chat.exam = { id: "nova", respostas: ["b"] };
    reverterProva(chat, anterior, false);
    expect(chat.exam.id).toBe("nova");
  });
});
