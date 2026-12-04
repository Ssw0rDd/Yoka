import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));
vi.mock("./entrar/acoes", () => ({ sair: async () => undefined }));

import { TelaBloqueio } from "./tela-bloqueio";

describe("tela de pausa", () => {
  it("mostra o bloqueio, o motivo e o botão Sair", () => {
    const html = renderToStaticMarkup(<TelaBloqueio motivo="Fora do combinado" ate={null} />);
    expect(html).toContain("A equipe bloqueou sua conta.");
    expect(html).toContain("Fora do combinado");
    expect(html).toContain("Sem prazo. A equipe precisa soltar a conta.");
    expect(html).toContain("Sair");
  });
});
