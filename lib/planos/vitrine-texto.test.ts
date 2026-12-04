import { describe, expect, it } from "vitest";
import { avisoDaConciliacao, rotuloAssinar } from "./vitrine-texto";

describe("textos da vitrine", () => {
  it("não oferece botão no plano atual nem no livre", () => {
    expect(rotuloAssinar(false, true, false)).toBeNull();
    expect(rotuloAssinar(false, false, true)).toBeNull();
    expect(rotuloAssinar(false, false, false)).toBe("Comprar 30 dias");
    expect(rotuloAssinar(true, false, false)).toBe("Abrindo…");
  });

  it("distingue cada situação confirmada pela Z.PAY", () => {
    expect(avisoDaConciliacao("paid")).toEqual({ tipo: "pago", texto: "Pagamento confirmado." });
    expect(avisoDaConciliacao("pending")).toEqual({ tipo: "aberto", texto: "Pagamento ainda aberto na Z.PAY." });
    expect(avisoDaConciliacao("expired")).toEqual({ tipo: "expirado", texto: "Esse pagamento expirou." });
    expect(avisoDaConciliacao("failed")).toEqual({ tipo: "falhou", texto: "Esse pagamento falhou." });
    expect(avisoDaConciliacao(undefined)).toBeNull();
    expect(avisoDaConciliacao("outra coisa")).toBeNull();
  });
});
