import { beforeEach, describe, expect, it, vi } from "vitest";

const usuarioId = vi.hoisted(() => vi.fn());
vi.mock("@/lib/identidade/sessao", () => ({ usuarioId }));
vi.mock("@/lib/api/bloqueio", () => ({ freioBloqueio: async () => null }));

import { GET } from "./route";

describe("proxy de imagem", () => {
  beforeEach(() => usuarioId.mockReset());

  it("sem sessão não busca", async () => {
    usuarioId.mockResolvedValue(null);
    const resposta = await GET(new Request("http://localhost/api/imagem?src=https://exemplo.com/a.png"));
    expect(resposta.status).toBe(401);
  });

  it("IP privado é recusado", async () => {
    usuarioId.mockResolvedValue("ana");
    const resposta = await GET(new Request("http://localhost/api/imagem?src=https://127.0.0.1/secreta.png"));
    expect(resposta.status).toBe(400);
  });
});
