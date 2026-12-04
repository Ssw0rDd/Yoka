import { describe, expect, it } from "vitest";
import { novosCartoes, paraRevisar, responderCartao } from "./revisao";
import type { Cartao } from "@/lib/tutor/types";

const AGORA = Date.parse("2026-10-17T12:00:00.000Z");
const DIA = 86_400_000;

function cartao(parcial: Partial<Cartao> = {}): Cartao {
  return {
    id: "c1",
    frente: "O que é um gás nobre?",
    verso: "Elemento que quase não reage.",
    caixa: 1,
    proxima: new Date(AGORA).toISOString(),
    ...parcial,
  };
}

describe("revisão de cartões", () => {
  it("acertar sobe uma caixa e afasta a próxima revisão", () => {
    const depois = responderCartao(cartao(), "acertei", AGORA);
    expect(depois.caixa).toBe(2);
    expect(Date.parse(depois.proxima)).toBe(AGORA + DIA);
    expect(responderCartao(cartao({ caixa: 5 }), "acertei", AGORA).caixa).toBe(5);
  });

  it("errar volta para a caixa 1, para rever agora", () => {
    const depois = responderCartao(cartao({ caixa: 4 }), "errei", AGORA);
    expect(depois.caixa).toBe(1);
    expect(Date.parse(depois.proxima)).toBe(AGORA);
  });

  it("só aparece para revisar o que já venceu, e o recém-errado vai para o fim", () => {
    const errado = responderCartao(cartao({ id: "b", caixa: 3 }), "errei", AGORA);
    const lista = [
      errado,
      cartao({ id: "a", caixa: 3, proxima: new Date(AGORA - DIA).toISOString() }),
      cartao({ id: "c", caixa: 2, proxima: new Date(AGORA + DIA).toISOString() }),
      cartao({ id: "d", caixa: 1, proxima: new Date(AGORA - 2 * DIA).toISOString() }),
    ];
    expect(paraRevisar(lista, AGORA).map((item) => item.id)).toEqual(["d", "a", "b"]);
  });

  it("cartão marcado para daqui a poucos segundos ainda entra na fila", () => {
    const quase = cartao({ id: "quase", proxima: new Date(AGORA + 30_000).toISOString() });
    const longe = cartao({ id: "longe", proxima: new Date(AGORA + DIA).toISOString() });
    expect(paraRevisar([quase, longe], AGORA).map((item) => item.id)).toEqual(["quase"]);
  });

  it("cartão novo com a mesma frente, mesmo com acento e pontuação diferentes, não entra", () => {
    let n = 0;
    const gerados = novosCartoes(
      [cartao()],
      [
        { frente: "o que e um gas nobre", verso: "repetido" },
        { frente: "Quem descobriu o argônio?", verso: "Rayleigh e Ramsay, em 1894." },
        { frente: "", verso: "sem frente" },
      ],
      AGORA,
      () => `novo-${++n}`,
    );
    expect(gerados.map((item) => item.frente)).toEqual(["Quem descobriu o argônio?"]);
    expect(gerados[0]?.caixa).toBe(1);
  });
});
