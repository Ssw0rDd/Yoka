// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Pratica } from "./pratica";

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

function montar() {
  act(() => raiz.render(<Pratica chave="delta" pergunta="Em x^2 - 7x + 10 = 0, quanto vale Δ?" resposta="9" dica="Δ = b^2 - 4ac" explicacao="Δ = 49 - 40 = 9" />));
}

function digitar(valor: string) {
  const campo = caixa.querySelector<HTMLInputElement>(".pratica-campo")!;
  const definir = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    definir.call(campo, valor);
    campo.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function conferir() {
  act(() => caixa.querySelector(".pratica-linha")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
}

describe("exercício na resposta", () => {
  it("não mostra a resposta antes de tentar", () => {
    montar();
    expect(caixa.textContent).toContain("Tente agora");
    expect(caixa.textContent).not.toContain("49 - 40");
    expect(caixa.querySelector(".pratica-resolucao")).toBeNull();
  });

  it("acerto mostra a resolução", () => {
    montar();
    digitar("9");
    conferir();
    expect(caixa.querySelector(".pratica")?.getAttribute("data-estado")).toBe("certo");
    expect(caixa.textContent).toContain("Acertou de primeira");
    expect(caixa.textContent).toContain("49 - 40");
  });

  it("erro libera dica, depois a resolução", () => {
    montar();
    digitar("10");
    conferir();
    expect(caixa.querySelector(".pratica")?.getAttribute("data-estado")).toBe("errado");
    expect(caixa.textContent).toContain("Ver dica");
    expect(caixa.textContent).not.toContain("Ver resolução");
    digitar("11");
    conferir();
    const ver = [...caixa.querySelectorAll("button")].find((botao) => botao.textContent?.includes("Ver resolução"))!;
    act(() => ver.click());
    expect(caixa.querySelector(".pratica")?.getAttribute("data-estado")).toBe("revelado");
    expect(caixa.textContent).toContain("Resposta: 9");
  });

  it("o rascunho abre ao lado e manda o resultado da conta para a resposta", () => {
    montar();
    const lado = caixa.querySelector(".pratica-lado");
    expect(lado).not.toBeNull();
    const conta = lado!.querySelector<HTMLInputElement>("#" + CSS.escape(lado!.querySelector("input")!.id))!;
    const definir = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    act(() => {
      definir.call(conta, "49-40");
      conta.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const usar = [...lado!.querySelectorAll("button")].find((botao) => botao.textContent?.includes("Usar 9"))!;
    act(() => usar.click());
    expect(caixa.querySelector<HTMLInputElement>(".pratica-campo")!.value).toBe("9");
    const esconder = [...caixa.querySelectorAll("button")].find((botao) => botao.textContent?.includes("Esconder rascunho"))!;
    act(() => esconder.click());
    expect(caixa.querySelector(".pratica-lado")).toBeNull();
  });

  it("depois de acertar, o rascunho sai de cena", () => {
    montar();
    digitar("9");
    conferir();
    expect(caixa.querySelector(".pratica-lado")).toBeNull();
  });

});
