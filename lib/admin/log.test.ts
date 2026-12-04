import { describe, expect, it } from "vitest";
import { detalheDoLog, registroDe, registroLido } from "./log";

describe("log do admin", () => {
  it("omite senha, cookie, Authorization e DATA_KEY", () => {
    expect(detalheDoLog("senha=segredo cookie=abc Authorization: Bearer tok DATA_KEY=k")).toBe(
      "[omitido] [omitido] [omitido] [omitido]",
    );
    expect(registroDe("reset", "password=hunter2").detalhe).not.toMatch(/hunter2/i);
    expect(detalheDoLog("token=abc123 tokens: 40")).toBe("[omitido] tokens: 40");
  });

  it("liga o registro à pessoa só com ID válido e relê do disco com segurança", () => {
    expect(registroDe("login", "entrou", 0, "ana").userId).toBe("ana");
    expect(registroDe("login", "entrou", 0, "x".repeat(81))).not.toHaveProperty("userId");
    expect(registroLido({ id: "r", em: "2026-12-04T12:00:00.000Z", tipo: "voz", detalhe: "senha=1", userId: "ana" }))
      .toEqual({ id: "r", em: "2026-12-04T12:00:00.000Z", tipo: "voz", detalhe: "[omitido]", userId: "ana" });
    expect(registroLido({ id: "r", em: "ontem", tipo: "voz" })).toBeNull();
    expect(registroLido({ id: "r", em: "2026-12-04T12:00:00.000Z", tipo: "segredo" })).toBeNull();
  });
});
