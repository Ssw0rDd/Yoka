import { describe, expect, it } from "vitest";
import { hashDoToken, novoTokenProva, tokenLimpo } from "./token";

describe("token da prova", () => {
  it("é opaco e o hash não devolve o token", () => {
    const { token, hash } = novoTokenProva();
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(token.length).toBeGreaterThanOrEqual(16);
    expect(hash).toBe(hashDoToken(token));
    expect(hash).not.toBe(token);
  });

  it("recusa token com lixo", () => {
    expect(tokenLimpo("")).toBeNull();
    expect(tokenLimpo("curto")).toBeNull();
    expect(tokenLimpo("aaaaaaaaaaaaaaaa<script>")).toBeNull();
    expect(tokenLimpo("abcdefghijklmnopqrstuv")).toBe("abcdefghijklmnopqrstuv");
  });
});
