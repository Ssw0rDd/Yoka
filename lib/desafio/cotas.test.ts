import { describe, expect, it } from "vitest";
import { tetoDesafioDoDia } from "./cotas";

describe("cota do desafio", () => {
  it("Livre gera uma vez ao dia; pagos geram mais", () => {
    expect(tetoDesafioDoDia("livre")).toBe(1);
    expect(tetoDesafioDoDia("estudo")).toBe(5);
    expect(tetoDesafioDoDia("foco")).toBe(10);
    expect(tetoDesafioDoDia("tutor")).toBe(20);
  });
});
