import { describe, expect, it } from "vitest";
import { atalhoDesfazerDesenho } from "./atalhos";

function tecla(closest: (seletor: string) => unknown) {
  return {
    key: "z",
    ctrlKey: true,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    target: { closest },
  };
}

describe("atalho de desfazer desenho", () => {
  it("Ctrl+Z na prova modal vale se o alvo está em data-atalho-desenho", () => {
    expect(
      atalhoDesfazerDesenho(
        tecla((seletor) => {
          if (seletor === "[aria-modal='true']") return {};
          if (seletor === "[data-atalho-desenho]") return {};
          return null;
        }),
      ),
    ).toBe(true);
  });

  it("Ctrl+Z em modal sem data-atalho-desenho não desfaz", () => {
    expect(atalhoDesfazerDesenho(tecla((seletor) => (seletor === "[aria-modal='true']" ? {} : null)))).toBe(false);
  });
});
