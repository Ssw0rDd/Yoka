import { describe, expect, it } from "vitest";
import { ipDoCliente } from "./ip";

const pedido = (headers: Record<string, string>) => new Request("https://yoka.test/", { headers });

describe("IP do cliente", () => {
  it("prefere o x-real-ip que o proxy preenche", () => {
    expect(ipDoCliente(pedido({ "x-forwarded-for": "6.6.6.6, 1.2.3.4", "x-real-ip": "1.2.3.4" }))).toBe("1.2.3.4");
  });

  it("sem x-real-ip, ignora o que o cliente inventou no começo do x-forwarded-for", () => {
    expect(ipDoCliente(pedido({ "x-forwarded-for": "6.6.6.6, 1.2.3.4" }))).toBe("1.2.3.4");
    expect(ipDoCliente(pedido({ "x-forwarded-for": "1.2.3.4" }))).toBe("1.2.3.4");
  });

  it("sem cabeçalho nenhum, devolve null", () => {
    expect(ipDoCliente(pedido({}))).toBeNull();
  });
});
