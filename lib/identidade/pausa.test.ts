import { describe, expect, it } from "vitest";
import { instanteDaPausa, esperaDaPausa, diaEmSaoPauloTexto, pausaAoRenovar, pausaDoCorpo, publicarPausa, relogioEmSaoPaulo, textoDaPausa, verificacaoPendente } from "./pausa";

describe("texto da pausa", () => {
  it("mostra o motivo e o horário de São Paulo", () => {
    const texto = textoDaPausa({ motivo: "Fora do combinado", ate: "2026-10-18T18:00:00.000Z" });
    expect(texto.titulo).toBe("A equipe bloqueou sua conta.");
    expect(texto.motivo).toBe("Fora do combinado");
    expect(texto.prazo).toBe("Volta em 18 de outubro às 15:00.");
    expect(texto.aviso).toBe("A equipe bloqueou sua conta até 18 de outubro às 15:00. Motivo: Fora do combinado");
  });

  it("sem prazo diz que a equipe precisa soltar", () => {
    const texto = textoDaPausa({ motivo: null, ate: null });
    expect(texto.motivo).toBe("A equipe bloqueou o acesso ao estudo.");
    expect(texto.prazo).toBe("Sem prazo. A equipe precisa soltar a conta.");
    expect(texto.aviso).toBe("A equipe bloqueou sua conta.");
    expect(textoDaPausa({ motivo: "Fora", ate: "nao-e-data" }).prazo).toBe("Sem prazo. A equipe precisa soltar a conta.");
    expect(instanteDaPausa("nao-e-data")).toBeNull();
    expect(relogioEmSaoPaulo("2026-10-18T18:00:00.000Z")).toBe("18 de outubro às 15:00");
    expect(diaEmSaoPauloTexto("2026-10-18T02:00:00.000Z")).toBe("17 de outubro");
    expect(relogioEmSaoPaulo("nao-e-data")).toBe("");
    expect(diaEmSaoPauloTexto("")).toBe("");
    expect(esperaDaPausa("2026-10-18T18:00:00.000Z", Date.parse("2026-10-18T17:00:00.000Z"))).toBe(3_600_000);
    expect(esperaDaPausa("2026-10-18T18:00:00.000Z", Date.parse("2026-10-18T18:00:00.000Z"))).toBe(0);
    expect(esperaDaPausa(null, Date.parse("2026-10-18T18:00:00.000Z"))).toBeNull();
    const prazo = "2026-10-18T18:00:00.000Z";
    const noPrazo = Date.parse(prazo);
    expect(verificacaoPendente(prazo, noPrazo - 1000, [])).toBeNull();
    expect(verificacaoPendente(prazo, noPrazo, [])).toBe(prazo);
    expect(verificacaoPendente(prazo, noPrazo, [prazo])).toBeNull();
    expect(verificacaoPendente(null, noPrazo, [])).toBeNull();
    const local = { motivo: "Fora do combinado", ate: "2026-10-18T18:00:00.000Z" };
    expect(pausaAoRenovar(local, 1, 1)).toEqual({ pausa: local, visto: 1 });
    expect(pausaAoRenovar(local, 2, 1)).toEqual({ pausa: null, visto: 2 });
  });

  it("avisa a tela quando a leitura encontra o bloqueio", () => {
    const eventos: CustomEvent<unknown>[] = [];
    const anterior = globalThis.window;
    globalThis.window = { dispatchEvent: (evento: Event) => { eventos.push(evento as CustomEvent<unknown>); return true; } } as unknown as Window & typeof globalThis;
    try {
      expect(publicarPausa({ error: { code: "BLOQUEIO", motivo: "Fora", ate: "2026-10-18T18:00:00.000Z" } })).toEqual({
        motivo: "Fora",
        ate: "2026-10-18T18:00:00.000Z",
      });
      expect(eventos[0]?.detail).toEqual({ motivo: "Fora", ate: "2026-10-18T18:00:00.000Z" });
      expect(publicarPausa({ error: { code: "VOZ_INDISPONIVEL", message: "A leitura falhou." } })).toBeNull();
      expect(eventos).toHaveLength(1);
    } finally {
      globalThis.window = anterior;
    }
  });
  it("lê o bloqueio no corpo da resposta sem derrubar a sessão", () => {
    expect(
      pausaDoCorpo({
        error: { code: "BLOQUEIO", message: "aviso", motivo: "Fora do combinado", ate: "2026-10-18T18:00:00.000Z" },
      }),
    ).toEqual({ motivo: "Fora do combinado", ate: "2026-10-18T18:00:00.000Z" });
    expect(pausaDoCorpo({ error: { code: "LIMITE", message: "calma" } })).toBeNull();
  });
});
