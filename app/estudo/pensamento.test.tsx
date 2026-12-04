// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { etapasValidas, Pensando, ResumoPensamento } from "./pensamento";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const atividade = { indicador: "barras", movimento: "normal" } as never;
const mensagens = {} as never;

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

describe("pensamento da Yoka", () => {
  it("ignora etapa desconhecida", () => {
    expect(etapasValidas([{ id: "entender" }, { id: "hackear" }, { id: "buscar", detalhe: "3 fontes" }]).map((etapa) => etapa.id)).toEqual(["entender", "buscar"]);
  });

  it("mostra a etapa atual e marca as anteriores como feitas", () => {
    const html = renderToStaticMarkup(
      <Pensando desde={0} tipo="fala" texto="oi" atividade={atividade} mensagens={mensagens} etapas={[{ id: "entender" }, { id: "buscar", detalhe: "3 fontes" }]} />,
    );
    expect(html).toContain('aria-label="Procurando boas fontes"');
    expect(html).toContain("Entendeu o pedido");
    expect(html).toContain("3 fontes");
    expect(html.match(/data-feita="true"/g)).toHaveLength(1);
  });

  it("o resumo abre e fecha a linha do que foi feito", () => {
    act(() => raiz.render(<ResumoPensamento pensamento={{ segundos: 6, etapas: [{ id: "entender" }, { id: "escrever" }] }} />));
    const botao = caixa.querySelector("button")!;
    expect(botao.textContent).toContain("Pensou por 6s");
    expect(botao.getAttribute("aria-expanded")).toBe("false");
    act(() => botao.click());
    expect(botao.getAttribute("aria-expanded")).toBe("true");
    expect(caixa.textContent).toContain("Escreveu a explicação");
  });

  it("sem etapas o resumo não aparece", () => {
    expect(renderToStaticMarkup(<ResumoPensamento pensamento={{ segundos: 2, etapas: [] }} />)).toBe("");
  });
});
