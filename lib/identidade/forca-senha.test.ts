import { describe, expect, it } from "vitest";
import { forcaSenha, rotuloForca } from "./forca-senha";

describe("força da senha", () => {
  it("é fraca abaixo de 8 caracteres ou com um tipo só", () => {
    expect(forcaSenha("")).toBe("fraca");
    expect(forcaSenha("curta")).toBe("fraca");
    expect(forcaSenha("sozinhoo")).toBe("fraca");
    expect(rotuloForca("fraca")).toBe("Fraca");
  });

  it("é ok com 8 caracteres e dois tipos", () => {
    expect(forcaSenha("senha123")).toBe("ok");
    expect(rotuloForca("ok")).toBe("Ok");
  });

  it("é boa com 12 caracteres e três tipos", () => {
    expect(forcaSenha("Senha-longa1")).toBe("boa");
    expect(rotuloForca("boa")).toBe("Boa");
  });
});
