import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../entrar/acoes", () => ({ sair: async () => undefined }));
vi.mock("@/lib/cliente/api", () => ({ api: {}, mensagemDe: () => "" }));

import { perfilVazio } from "@/lib/diario/perfil";
import { Configuracao, SECOES, TONS_ROTULO } from "./configuracao";
import { TONS } from "@/lib/tutor/tom";

const base = {
  fechar: () => undefined,
  aoSalvar: () => undefined,
  perfil: { ...perfilVazio(), nome: "Ana" },
  plano: { id: "livre" as const, nome: "Livre", restantes: 3, voz: false, emailSemanal: false },
  usuario: { id: "u1", nome: "Ana", email: "ana@example.test", admin: false },
  smtpConfigurado: false,
};

describe("preferências", () => {
  it("fechada não renderiza o conteúdo", () => {
    const html = renderToStaticMarkup(<Configuracao {...base} aberta={false} />);
    expect(html).not.toContain("Sua foto");
  });

  it("oferece todas as seções e um rótulo para cada tom do servidor", () => {
    expect(SECOES.map((secao) => secao.id)).toEqual(["perfil", "aparencia", "tutor", "voz", "rotina", "conta"]);
    expect(TONS_ROTULO.map((tom) => tom.id).sort()).toEqual([...TONS].sort());
  });
});
