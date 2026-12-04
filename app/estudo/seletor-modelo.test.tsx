// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SeletorModelo, type OpcaoModelo } from "./seletor-modelo";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const MODELOS: OpcaoModelo[] = [
  { id: "yoka-leve", nome: "Yoka Leve", descricao: "Rápido", planoMinimo: "livre", liberado: true, ligado: true },
  { id: "yoka-agil", nome: "Yoka Ágil", descricao: "Ágil", planoMinimo: "estudo", liberado: true, ligado: true },
  { id: "yoka-pro", nome: "Yoka Pro", descricao: "Forte", planoMinimo: "foco", liberado: false, ligado: true },
  { id: "yoka-max", nome: "Yoka Max", descricao: "O melhor", planoMinimo: "tutor", liberado: false, ligado: false },
];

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

describe("seletor de modelo", () => {
  it("mostra o atual, trava o que o plano não libera e troca o liberado", async () => {
    const escolher = vi.fn(async () => undefined);
    act(() => raiz.render(<SeletorModelo modelos={MODELOS} atual="yoka-leve" escolher={escolher} />));
    const botao = caixa.querySelector("button")!;
    expect(botao.textContent).toContain("Yoka Leve");
    act(() => botao.click());
    const opcoes = [...caixa.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')];
    expect(opcoes).toHaveLength(4);
    expect(opcoes[0]!.getAttribute("aria-checked")).toBe("true");
    expect(opcoes[2]!.getAttribute("aria-disabled")).toBe("true");
    expect(opcoes[2]!.textContent).toContain("Foco");
    expect(opcoes[3]!.textContent).toContain("Pausado");
    expect(caixa.textContent).toContain("Ver planos");
    act(() => opcoes[2]!.click());
    expect(escolher).not.toHaveBeenCalled();
    await act(async () => opcoes[1]!.click());
    expect(escolher).toHaveBeenCalledWith("yoka-agil");
  });
});
