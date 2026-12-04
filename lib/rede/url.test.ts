import { describe, expect, it } from "vitest";
import { ipPrivado, urlHttp, urlHttpsPublica } from "./url";

describe("url", () => {
  it("recusa javascript e IP privado", () => {
    expect(urlHttp("javascript:alert(1)")).toBeNull();
    expect(urlHttp("https://enciclopedia.example/bastilha")).toBe(
      "https://enciclopedia.example/bastilha",
    );
    expect(urlHttpsPublica("https://127.0.0.1/secreta")).toBeNull();
    expect(urlHttpsPublica("http://enciclopedia.example/a")).toBeNull();
    expect(ipPrivado("10.1.1.1")).toBe(true);
    expect(ipPrivado("8.8.8.8")).toBe(false);
  });

  it("IPv6 público passa, IPv6 local não", () => {
    expect(ipPrivado("2a02:ec80:700:ed1a::1")).toBe(false);
    expect(ipPrivado("2606:4700::6810:1")).toBe(false);
    expect(ipPrivado("::1")).toBe(true);
    expect(ipPrivado("fd12:3456::1")).toBe(true);
    expect(ipPrivado("fe80::1")).toBe(true);
    expect(ipPrivado("::ffff:10.0.0.1")).toBe(true);
  });
});
