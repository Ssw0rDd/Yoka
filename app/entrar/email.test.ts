import { describe, expect, it } from "vitest";
import { sugestaoDeEmail } from "./email";

describe("sugestão de e-mail", () => {
  it("corrige erro comum de domínio", () => {
    expect(sugestaoDeEmail("ana@gmial.com")).toBe("ana@gmail.com");
    expect(sugestaoDeEmail("Ana@Hotmal.com")).toBe("ana@hotmail.com");
    expect(sugestaoDeEmail("bia@outlok.com")).toBe("bia@outlook.com");
    expect(sugestaoDeEmail("caio@gmail.con")).toBe("caio@gmail.com");
  });

  it("não mexe em domínio certo ou desconhecido", () => {
    expect(sugestaoDeEmail("ana@gmail.com")).toBeNull();
    expect(sugestaoDeEmail("ana@escola.edu.br")).toBeNull();
    expect(sugestaoDeEmail("ana@empresa.com")).toBeNull();
    expect(sugestaoDeEmail("ana")).toBeNull();
    expect(sugestaoDeEmail("ana@")).toBeNull();
  });
});
