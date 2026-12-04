import { describe, expect, it } from "vitest";
import { ipDoPedido, origemDoPedido } from "./pedido";

describe("pedido da prova pública", () => {
  it("lê o IP do proxy e a origem da URL", () => {
    const req = new Request("https://yoka.test/api/provas/links/abc", {
      headers: { "x-forwarded-for": "1.2.3.4, 9.9.9.9", "x-real-ip": "8.8.8.8" },
    });
    expect(ipDoPedido(req)).toBe("8.8.8.8");
    expect(origemDoPedido(req)).toBe("https://yoka.test");
  });
});
