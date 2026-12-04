import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./acoes", () => ({
  criarConta: async () => "",
  entrarConta: async () => "",
  entrarGoogle: async () => {},
}));

import { TelaEntrar } from "./tela";

describe("botão do Google", () => {
  it("bloqueado aparece desligado e sem formulário de envio", () => {
    const html = renderToStaticMarkup(<TelaEntrar google={false} googleBloqueado />);
    expect(html).toContain("Google em breve");
    expect(html).toMatch(/<button type="button"[^>]*disabled/);
    expect(html).not.toContain("Continuar com Google");
  });

  it("sem credenciais e sem bloqueio, nem aparece", () => {
    const html = renderToStaticMarkup(<TelaEntrar google={false} />);
    expect(html).not.toContain("Google");
  });
});
