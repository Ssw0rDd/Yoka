import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../entrar/acoes", () => ({ sair: async () => undefined }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));

import { CartaoPlano, Vitrine, type OpcaoPlano } from "./vitrine";

const foco: OpcaoPlano = {
  id: "foco", nome: "Foco", precoCentavos: 3900, perguntasDia: 80, resumo: "Oitenta perguntas.",
  precoFinal: 1950, desconto: 50, playground: true, figuras: true, voz: false, prioridade: 1,
  inclui: ["80 perguntas por dia", "Playground", "Prioridade na fila"],
};

describe("vitrine de planos", () => {
  it("antes da resposta do servidor não inventa preço", () => {
    const html = renderToStaticMarkup(<Vitrine liberacao={0} />);
    expect(html).toContain("Estude no seu ritmo.");
    expect(html).not.toContain("R$");
  });

  it("mostra o preço do servidor, risca o antigo e marca o recomendado", () => {
    const html = renderToStaticMarkup(
      <CartaoPlano plano={foco} indice={0} atual={false} precoAtual={0} ocupado={false} travado={false} assinar={() => {}} />,
    ).replace(/ /g, " ");
    expect(html).toContain("<s>R$ 39,00</s>");
    expect(html).toContain("−50%");
    expect(html).toContain("R$ 19,50");
    expect(html).toContain("Mais escolhido");
    expect(html).toContain("Comprar 30 dias");
  });

  it("o plano atual não oferece compra", () => {
    const html = renderToStaticMarkup(
      <CartaoPlano plano={foco} indice={0} atual precoAtual={1950} ocupado={false} travado={false} assinar={() => {}} />,
    );
    expect(html).toContain("Seu plano");
    expect(html).not.toContain("Comprar 30 dias");
  });
});
