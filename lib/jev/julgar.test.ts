import { describe, expect, it } from "vitest";
import { acaoDe, CONFIANCA_ROTA, NOUL_ABUSO, PERGUNTA_ABUSO } from "./julgar";

describe("julgamento do Jev", () => {
  it("explica direto quando a rota é clara", () => {
    expect(acaoDe({ rota: "explicar", confianca: 0.8, abuso: 0.1 })).toBe("explicar");
    expect(acaoDe({ rota: "prova", confianca: 0.7, abuso: 0.1 })).toBe("prova");
    expect(acaoDe({ rota: "cartoes", confianca: 0.7, abuso: 0.1 })).toBe("cartoes");
  });

  it("deixa a triagem grande quando falta certeza ou quando ainda é preciso perguntar", () => {
    expect(acaoDe(null)).toBe("triagem");
    expect(CONFIANCA_ROTA).toBe(0.55);
    expect(acaoDe({ rota: "explicar", confianca: 0.54, abuso: 0.1 })).toBe("triagem");
    expect(acaoDe({ rota: "explicar", confianca: 0.55, abuso: 0.1 })).toBe("explicar");
    expect(acaoDe({ rota: "explicar", confianca: 0.4, abuso: 0.1 })).toBe("triagem");
    expect(acaoDe({ rota: "perguntar", confianca: 0.95, abuso: 0.1 })).toBe("triagem");
  });

  it("recusa só um abuso quase certo, mesmo que a rota pareça explicar", () => {
    expect(acaoDe({ rota: "explicar", confianca: 0.99, abuso: NOUL_ABUSO })).toBe("recusar");
    expect(acaoDe({ rota: "explicar", confianca: 0.99, abuso: NOUL_ABUSO - 0.01 })).toBe("explicar");
  });

  it("a pergunta de abuso cobre gabarito, chave e o que não é estudo", () => {
    expect(PERGUNTA_ABUSO).toMatch(/gabarito/);
    expect(PERGUNTA_ABUSO).toMatch(/chave/);
    expect(PERGUNTA_ABUSO).toMatch(/jailbreak/);
    expect(NOUL_ABUSO).toBe(0.9);
  });
});
