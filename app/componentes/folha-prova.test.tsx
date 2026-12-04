import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { ProvaPublica } from "@/lib/tutor/types";
import { navegarRadios } from "@/lib/cliente/radios";
import { FolhaProva } from "./folha-prova";

const prova: ProvaPublica = {
  id: "prova-1",
  createdAt: "2026-10-19T12:00:00.000Z",
  items: [{ id: "q1", kind: "multipla", stem: "Calcule \\frac{x}{y}, \\dfrac{x^{2}}{y} e x^2.", choices: [{ key: "A", label: "x / y" }] }],
  respostas: null,
  resultados: null,
  score: null,
  praise: "",
  critique: "",
};

describe("matemática na prova", () => {
  it("mostra fração TeX no enunciado, fração espaçada na alternativa e potência acessível", () => {
    const html = renderToStaticMarkup(
      <FolhaProva
        chatId="chat-1"
        prova={prova}
        desenhos={{}}
        materia="Álgebra"
        ocupado={false}
        corrigindo={false}
        erro=""
        onEntregar={() => {}}
        onNovaProva={() => {}}
      />,
    );
    expect(html).toContain('aria-label="x dividido por y"');
    expect(html.match(/aria-label="x dividido por y"/g)).toHaveLength(2);
    expect(html).toContain('aria-label="x elevado a 2 dividido por y"');
    expect(html).toContain('aria-label="x elevado a 2"');
    expect(html).toContain('class="questao movimento-padrao"');
    expect(html).toContain("Imprimir");
    expect(html).toContain("Baixar PDF");
    expect(html).toContain('/api/chats/chat-1/provas/prova-1/pdf');
    expect(html).toContain("Para mim");
    expect(html).toContain("Para aplicar");
    expect(html).not.toContain("Copiar link");
    expect(html).toContain("so-tela");
    expect(html.toLowerCase()).not.toContain("gabarito");
  });

  it("folha pública some turma e não traz gabarito", () => {
    const html = renderToStaticMarkup(
      <FolhaProva
        chatId=""
        prova={prova}
        desenhos={{}}
        materia="Frações"
        ocupado={false}
        corrigindo={false}
        erro=""
        onEntregar={() => {}}
        onNovaProva={() => {}}
        publica
      />,
    );
    expect(html).not.toContain("Para mim");
    expect(html).not.toContain("Para aplicar");
    expect(html).not.toContain("Copiar link");
    expect(html).not.toContain("Baixar PDF");
    expect(html.toLowerCase()).not.toContain("gabarito");
  });

  it("para aplicar mostra link e some o responder da folha", () => {
    const html = renderToStaticMarkup(
      <FolhaProva
        chatId="chat-1"
        prova={prova}
        desenhos={{}}
        materia="Álgebra"
        ocupado={false}
        corrigindo={false}
        erro=""
        onEntregar={() => {}}
        onNovaProva={() => {}}
        usoInicial="aplicar"
      />,
    );
    expect(html).toContain("aria-label=\"Para mim ou para a turma\"");
    expect(html).toContain("Copiar link");
    expect(html).toContain("O link vale por 7 dias e pode ser revogado");
    expect(html).not.toContain("Marque uma letra");
    expect(html).not.toContain("Responder");
    expect(html).toContain("Quem faz não vê gabarito");
  });

  it("deixa apenas a opção selecionada de cada grupo no caminho do Tab", () => {
    const html = renderToStaticMarkup(
      <FolhaProva
        chatId="chat-1"
        prova={prova}
        desenhos={{}}
        materia="Álgebra"
        ocupado={false}
        corrigindo={false}
        erro=""
        onEntregar={() => {}}
        onNovaProva={() => {}}
      />,
    );
    expect(html.match(/role="radio" aria-checked="true" tabindex="0"/g)).toHaveLength(2);
    expect(html.match(/role="radio" aria-checked="false" tabindex="-1"/g)).toHaveLength(2);
  });

  it.each([
    ["ArrowRight", 0, 1], ["ArrowDown", 1, 0],
    ["ArrowLeft", 0, 1], ["ArrowUp", 1, 0],
    ["Home", 1, 0], ["End", 0, 1],
  ] as const)("%s muda foco e seleciona a opção", (tecla, origem, destino) => {
    const opcoes = [
      { focus: vi.fn(), click: vi.fn() },
      { focus: vi.fn(), click: vi.fn() },
    ];
    const impedir = vi.fn();
    navegarRadios({
      key: tecla,
      target: opcoes[origem],
      currentTarget: { querySelectorAll: () => opcoes },
      preventDefault: impedir,
    } as unknown as Parameters<typeof navegarRadios>[0]);
    expect(impedir).toHaveBeenCalledOnce();
    expect(opcoes[destino].focus).toHaveBeenCalledOnce();
    expect(opcoes[destino].click).toHaveBeenCalledOnce();
    expect(opcoes[origem].click).not.toHaveBeenCalled();
  });
});
