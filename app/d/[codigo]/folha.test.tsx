import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/cliente/api", () => ({ api: {}, mensagemDe: () => "" }));

import { FolhaDesafio } from "./folha";

describe("sala pública do desafio", () => {
  it("não embute questões nem gabarito antes de consultar o estado compartilhado", () => {
    const html = renderToStaticMarkup(<FolhaDesafio codigo="CDEFGH" />);
    expect(html).toContain("Sala CDEFGH");
    expect(html).toContain("Carregando a sala");
    expect(html).not.toContain("Capital");
    expect(html.toLowerCase()).not.toContain("kahoot");
  });
});
