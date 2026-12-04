import { beforeEach, describe, expect, it, vi } from "vitest";
import { normalizarPerfil } from "@/lib/diario/perfil";

const mocks = vi.hoisted(() => ({
  usuarioId: vi.fn(async () => "ana"),
  diarioAtual: vi.fn(),
  apagarFoto: vi.fn(async () => {}),
  gravarFoto: vi.fn(async () => {}),
  lerFoto: vi.fn(async (): Promise<{ bytes: Buffer; tipo: "image/jpeg" | "image/png" | "image/webp" } | null> => null),
  freioManutencao: vi.fn(async (): Promise<Response | null> => null),
}));

vi.mock("@/lib/identidade/sessao", () => ({ usuarioId: mocks.usuarioId }));
vi.mock("@/lib/diario/arquivo", () => ({ diarioAtual: mocks.diarioAtual }));
vi.mock("@/lib/diario/foto", () => ({
  apagarFoto: mocks.apagarFoto, gravarFoto: mocks.gravarFoto, lerFoto: mocks.lerFoto,
  tipoDaFoto: () => "image/png",
}));
vi.mock("@/lib/api/bloqueio", () => ({ freioBloqueio: async () => null }));
vi.mock("@/lib/api/manutencao", () => ({ freioManutencao: mocks.freioManutencao }));
vi.mock("@/lib/limite", () => ({ permitir: () => true }));

import { GET, POST } from "./route";

describe("foto do perfil", () => {
  beforeEach(() => {
    mocks.diarioAtual.mockReset();
    mocks.apagarFoto.mockClear();
    mocks.gravarFoto.mockClear();
    mocks.lerFoto.mockReset();
    mocks.freioManutencao.mockReset().mockResolvedValue(null);
  });

  it("não serve uma foto residual após a preferência ser desligada", async () => {
    mocks.diarioAtual.mockResolvedValue({ lerPerfil: () => normalizarPerfil({ temFoto: false }) });
    mocks.lerFoto.mockResolvedValue({ bytes: Buffer.from([0xff, 0xd8, 0xff]), tipo: "image/jpeg" });
    const resposta = await GET();
    expect(resposta.status).toBe(404);
    expect(mocks.lerFoto).not.toHaveBeenCalled();
  });

  it("restaura a foto anterior se o caderno não confirma a nova", async () => {
    const anterior = Buffer.from([0xff, 0xd8, 0xff]);
    mocks.lerFoto.mockResolvedValue({ bytes: anterior, tipo: "image/jpeg" });
    mocks.diarioAtual.mockResolvedValue({
      lerPerfil: () => normalizarPerfil({ temFoto: true }),
      gravarPerfilConfirmado: async () => { throw new Error("disco"); },
    });
    const corpo = new FormData();
    corpo.set("foto", new File([Buffer.from([0x89, 0x50, 0x4e, 0x47])], "foto.png", { type: "image/png" }));
    const resposta = await POST(new Request("http://localhost/api/perfil/foto", { method: "POST", body: corpo }));
    expect(resposta.status).toBe(503);
    expect(mocks.gravarFoto).toHaveBeenCalledTimes(2);
    expect(mocks.gravarFoto).toHaveBeenLastCalledWith("ana", anterior);
  });

  it("não grava foto se a manutenção começa antes da fila da conta", async () => {
    mocks.freioManutencao.mockResolvedValueOnce(null).mockResolvedValueOnce(Response.json({ error: { code: "MANUTENCAO", message: "Em manutenção." } }, { status: 503 }));
    mocks.diarioAtual.mockResolvedValue({
      lerPerfil: () => normalizarPerfil({ temFoto: false }),
      gravarPerfilConfirmado: async () => {},
    });
    const corpo = new FormData();
    corpo.set("foto", new File([Buffer.from([0x89, 0x50, 0x4e, 0x47])], "foto.png", { type: "image/png" }));
    const resposta = await POST(new Request("http://localhost/api/perfil/foto", { method: "POST", body: corpo }));
    expect(resposta.status).toBe(503);
    expect(mocks.gravarFoto).not.toHaveBeenCalled();
  });

  it("remove a foto nova se o perfil anterior não tinha foto", async () => {
    mocks.lerFoto.mockResolvedValue({ bytes: Buffer.from([0xff, 0xd8, 0xff]), tipo: "image/jpeg" });
    mocks.diarioAtual.mockResolvedValue({
      lerPerfil: () => normalizarPerfil({ temFoto: false }),
      gravarPerfilConfirmado: async () => { throw new Error("disco"); },
    });
    const corpo = new FormData();
    corpo.set("foto", new File([Buffer.from([0x89, 0x50, 0x4e, 0x47])], "foto.png", { type: "image/png" }));
    const resposta = await POST(new Request("http://localhost/api/perfil/foto", { method: "POST", body: corpo }));
    expect(resposta.status).toBe(503);
    expect(mocks.lerFoto).not.toHaveBeenCalled();
    expect(mocks.apagarFoto).toHaveBeenCalledWith("ana");
  });
});
