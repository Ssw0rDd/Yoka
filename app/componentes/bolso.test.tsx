// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Bolso } from "./bolso";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let raiz: Root;
let caixa: HTMLDivElement;

beforeEach(() => {
  caixa = document.createElement("div");
  document.body.append(caixa);
  raiz = createRoot(caixa);
});
afterEach(() => {
  act(() => raiz.unmount());
  caixa.remove();
});

function botao(texto: string) {
  return [...caixa.querySelectorAll("button")].find((item) => item.textContent?.trim() === texto || item.getAttribute("aria-label") === texto)!;
}

describe("ferramentas de bolso", () => {
  it("fechado não aparece", () => {
    act(() => raiz.render(<Bolso aberto={false} fechar={() => undefined} chave="c1" usar={() => undefined} />));
    expect(caixa.innerHTML).toBe("");
  });

  it("calcula pelo teclado e manda o resultado para a resposta", () => {
    const usar = vi.fn();
    act(() => raiz.render(<Bolso aberto fechar={() => undefined} chave="c1" usar={usar} />));
    for (const tecla of ["(", "7", ")", "x²", "−", "4", "0"]) act(() => botao(tecla).click());
    expect(caixa.querySelector("input")?.value).toBe("(7)^2-40");
    expect(caixa.querySelector("output")?.textContent).toContain("9");
    act(() => botao("=").click());
    expect(caixa.querySelector("input")?.value).toBe("9");
    expect(caixa.textContent).toContain("(7)^2-40");
    act(() => botao("Usar 9 na resposta").click());
    expect(usar).toHaveBeenCalledWith("9");
  });

  it("conta inválida avisa sem quebrar", () => {
    act(() => raiz.render(<Bolso aberto fechar={() => undefined} chave="c1" usar={() => undefined} />));
    for (const tecla of ["(", "2"]) act(() => botao(tecla).click());
    expect(caixa.querySelector("output")?.textContent?.length).toBeGreaterThan(3);
    expect(caixa.textContent).not.toContain("Usar");
  });
});
