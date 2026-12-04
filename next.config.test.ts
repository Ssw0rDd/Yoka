import { describe, expect, it } from "vitest";
import config from "./next.config";

describe("headers de segurança", () => {
  it("manda CSP sem frame, sem objeto, e DENY", async () => {
    const lista = await config.headers?.();
    const headers = lista?.[0]?.headers ?? [];
    const mapa = Object.fromEntries(headers.map((item) => [item.key, item.value]));
    expect(mapa["X-Frame-Options"]).toBe("DENY");
    expect(mapa["X-Content-Type-Options"]).toBe("nosniff");
    expect(mapa["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(mapa["Content-Security-Policy"]).toContain("object-src 'none'");
    expect(mapa["Permissions-Policy"]).toContain("camera=()");
  });
});
