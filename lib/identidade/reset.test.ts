import { describe, expect, it } from "vitest";
import { AVISO_RESET, cartaDoReset, hashDoToken, origemPublicaDoReset, tokenResetValido, urlDoReset } from "./reset";

describe("reset de senha", () => {
  it("exige HTTPS na origem de produção", () => {
    expect(origemPublicaDoReset("https://yoka.test/api/auth", true)).toBe("https://yoka.test");
    expect(origemPublicaDoReset("http://yoka.test", true)).toBeNull();
    expect(origemPublicaDoReset("https://usuario:senha@yoka.test", true)).toBeNull();
    expect(origemPublicaDoReset("http://localhost:3000", false)).toBe("http://localhost:3000");
  });
  it("o link fica no mesmo origin e não autentica outras rotas", () => {
    const url = urlDoReset("https://yoka.example/entrar", "abc_def-1234567890ABCDEF");
    expect(url).toBe("https://yoka.example/entrar/senha?t=abc_def-1234567890ABCDEF");
    expect(urlDoReset("javascript:alert(1)", "abc_def-1234567890ABCDEF")).toBeNull();
    expect(urlDoReset("https://evil.example", "abc")).toBeNull();
    expect(tokenResetValido("abc")).toBe(false);
  });

  it("o e-mail leva o link e o aviso público não diz se a conta existe", () => {
    const carta = cartaDoReset("https://yoka.example/entrar/senha?t=tok");
    expect(carta.texto).toContain("https://yoka.example/entrar/senha?t=tok");
    expect(carta.texto).toContain("Não entra na conta sozinho");
    expect(AVISO_RESET.toLowerCase()).toContain("se esse e-mail existir");
    expect(hashDoToken("a")).not.toBe(hashDoToken("b"));
  });
});
