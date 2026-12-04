import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./acoes", () => ({
  criarConta: async () => "",
  entrarConta: async () => "",
}));

import { FormularioConta } from "./formulario";

describe("formulário de entrar", () => {
  it("oferece e-mail, senha e envio no HTML inicial para preenchimento salvo", () => {
    const html = renderToStaticMarkup(<FormularioConta google={false} />);
    expect(html).toContain("E-mail");
    expect(html).toContain('id="entrar-senha"');
    expect(html).toMatch(/autocomplete="username"/i);
    expect(html).toMatch(/autocomplete="current-password"/i);
    expect(html).toContain('name="email"');
    expect(html).toContain('name="senha"');
    expect(html).toContain('type="submit"');
    expect(html).toContain("Esqueci a senha");
    expect(html).toContain("Criar conta");
    expect(html).not.toContain("kahoot");
  });
});
