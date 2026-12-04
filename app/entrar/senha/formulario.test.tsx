import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PedidoSenha, TrocaSenha } from "./formulario";

describe("recuperar senha na tela", () => {
  it("diz que o link não entra na conta", () => {
    const html = renderToStaticMarkup(<PedidoSenha />);
    expect(html).toContain("Esqueci a senha");
    expect(html).toContain("não entra na conta");
    expect(html).not.toContain("magic");
  });

  it("troca pede senha nova, não um botão de entrar", () => {
    const html = renderToStaticMarkup(<TrocaSenha token="abc" />);
    expect(html).toContain("Nova senha");
    expect(html).not.toMatch(/type="submit"[^>]*>Entrar/);
  });
});
