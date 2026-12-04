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
}));
vi.mock("@/lib/api/bloqueio", () => ({ freioBloqueio: async () => null }));
vi.mock("@/lib/api/manutencao", () => ({ freioManutencao: mocks.freioManutencao }));
vi.mock("@/lib/limite", () => ({ permitir: () => true }));

import { GET, PATCH } from "./route";

describe("preferências do perfil", () => {
  beforeEach(() => {
    mocks.usuarioId.mockReset();
    mocks.usuarioId.mockResolvedValue("ana");
    mocks.diarioAtual.mockReset();
    mocks.apagarFoto.mockClear();
    mocks.gravarFoto.mockClear();
    mocks.lerFoto.mockReset();
    mocks.lerFoto.mockResolvedValue(null);
    mocks.freioManutencao.mockReset().mockResolvedValue(null);
  });

  it("lê o perfil da sessão", async () => {
    mocks.diarioAtual.mockResolvedValue({
      lerPerfil: () => normalizarPerfil({ exemplos: true, figuras: false }),
      planoDe: () => ({ id: "estudo" }),
    });
    const resposta = await GET();
    expect(resposta.status).toBe(200);
    const corpo = await resposta.json() as { perfil: { exemplos: boolean; figuras: boolean } };
    expect(corpo.perfil.exemplos).toBe(true);
    expect(corpo.perfil.figuras).toBe(false);
  });

  it("sem sessão não lê perfil", async () => {
    mocks.usuarioId.mockResolvedValueOnce(null);
    const resposta = await GET();
    expect(resposta.status).toBe(401);
  });

  it("não confirma mudança quando o caderno falha", async () => {
    mocks.diarioAtual.mockResolvedValue({
      lerPerfil: () => normalizarPerfil(undefined),
      planoDe: () => ({ id: "livre" }),
      gravarPerfilConfirmado: async () => { throw new Error("disco"); },
    });
    const resposta = await PATCH(new Request("http://localhost/api/perfil", {
      method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ tema: "claro" }),
    }));
    expect(resposta.status).toBe(503);
  });

  it("não grava preferências se a manutenção começa antes da fila da conta", async () => {
    const gravar = vi.fn(async () => {});
    mocks.freioManutencao.mockResolvedValueOnce(null).mockResolvedValueOnce(Response.json({ error: { code: "MANUTENCAO", message: "Em manutenção." } }, { status: 503 }));
    mocks.diarioAtual.mockResolvedValue({
      lerPerfil: () => normalizarPerfil(undefined),
      planoDe: () => ({ id: "livre" }),
      gravarPerfilConfirmado: gravar,
    });
    const resposta = await PATCH(new Request("http://localhost/api/perfil", {
      method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ tema: "claro" }),
    }));
    expect(resposta.status).toBe(503);
    expect((await resposta.json()).error.code).toBe("MANUTENCAO");
    expect(gravar).not.toHaveBeenCalled();
  });

  it("restaura a foto quando a remoção antecede uma falha de gravação", async () => {
    const bytes = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
    mocks.lerFoto.mockResolvedValue({ bytes, tipo: "image/jpeg" });
    mocks.diarioAtual.mockResolvedValue({
      lerPerfil: () => normalizarPerfil({ temFoto: true }),
      planoDe: () => ({ id: "livre" }),
      gravarPerfilConfirmado: async () => { throw new Error("disco"); },
    });
    const resposta = await PATCH(new Request("http://localhost/api/perfil", {
      method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ temFoto: false }),
    }));
    expect(resposta.status).toBe(503);
    expect(mocks.apagarFoto).toHaveBeenCalledWith("ana");
    expect(mocks.gravarFoto).toHaveBeenCalledWith("ana", bytes);
  });

  it("Livre não liga o e-mail da rotina", async () => {
    const gravar = vi.fn(async () => {});
    mocks.diarioAtual.mockResolvedValue({
      lerPerfil: () => normalizarPerfil(undefined),
      planoDe: () => ({ id: "livre" }),
      gravarPerfilConfirmado: gravar,
    });
    const resposta = await PATCH(new Request("http://localhost/api/perfil", {
      method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ rotinaEmail: true, rotinaTexto: "química" }),
    }));
    const corpo = await resposta.json() as { perfil: { rotinaEmail: boolean; rotinaTexto: string } };
    expect(resposta.status).toBe(200);
    expect(corpo.perfil.rotinaEmail).toBe(false);
    expect(corpo.perfil.rotinaTexto).toBe("química");
    expect(gravar).toHaveBeenCalled();
  });

  it("Foco não liga o e-mail da rotina, mas Tutor pode consentir", async () => {
    const gravar = vi.fn(async () => {});
    let plano: "foco" | "tutor" = "foco";
    mocks.diarioAtual.mockResolvedValue({
      lerPerfil: () => normalizarPerfil(undefined),
      planoDe: () => ({ id: plano }),
      gravarPerfilConfirmado: gravar,
    });
    const pedido = () => new Request("http://localhost/api/perfil", {
      method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ rotinaEmail: true, rotinaTexto: "química" }),
    });
    const foco = await PATCH(pedido());
    expect((await foco.json() as { perfil: { rotinaEmail: boolean } }).perfil.rotinaEmail).toBe(false);
    plano = "tutor";
    const tutor = await PATCH(pedido());
    expect((await tutor.json() as { perfil: { rotinaEmail: boolean } }).perfil.rotinaEmail).toBe(true);
    expect(gravar).toHaveBeenCalledTimes(2);
  });

  it("deixa desligar uma preferência antiga depois do downgrade para Foco", async () => {
    const gravar = vi.fn(async () => {});
    mocks.diarioAtual.mockResolvedValue({
      lerPerfil: () => normalizarPerfil({ rotinaEmail: true, rotinaTexto: "história" }),
      planoDe: () => ({ id: "foco" }),
      gravarPerfilConfirmado: gravar,
    });
    const resposta = await PATCH(new Request("http://localhost/api/perfil", {
      method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ rotinaEmail: false }),
    }));
    expect((await resposta.json() as { perfil: { rotinaEmail: boolean } }).perfil.rotinaEmail).toBe(false);
    expect(gravar).toHaveBeenCalledOnce();
  });
  describe("nível de modelo", () => {
    const pedir = (modelo: unknown) => PATCH(new Request("http://localhost/api/perfil", {
      method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ modelo }),
    }));
    function diario(plano: string, desligados: string[] = []) {
      const gravar = vi.fn(async () => {});
      mocks.diarioAtual.mockResolvedValue({
        lerPerfil: () => normalizarPerfil(undefined),
        planoDe: () => ({ id: plano }),
        modelosDesligadosAtuais: () => desligados,
        gravarPerfilConfirmado: gravar,
      });
      return gravar;
    }

    it("guarda um nível que o plano libera", async () => {
      const gravar = diario("foco");
      const resposta = await pedir("yoka-pro");
      expect(resposta.status).toBe(200);
      expect((await resposta.json() as { perfil: { modelo?: string } }).perfil.modelo).toBe("yoka-pro");
      expect(gravar).toHaveBeenCalledWith("ana", expect.objectContaining({ modelo: "yoka-pro" }));
    });

    it("recusa com 403 um nível acima do plano, sem gravar", async () => {
      const gravar = diario("estudo");
      const resposta = await pedir("yoka-max");
      expect(resposta.status).toBe(403);
      const corpo = await resposta.json() as { error: { code: string; message: string } };
      expect(corpo.error.code).toBe("PROIBIDO");
      expect(corpo.error.message).toContain("Tutor");
      expect(gravar).not.toHaveBeenCalled();
    });

    it("recusa com 403 um nível desligado pelo admin", async () => {
      const gravar = diario("tutor", ["yoka-max"]);
      const resposta = await pedir("yoka-max");
      expect(resposta.status).toBe(403);
      expect((await resposta.json() as { error: { message: string } }).error.message).toContain("desligado");
      expect(gravar).not.toHaveBeenCalled();
    });

    it("recusa com 400 um nível desconhecido", async () => {
      const gravar = diario("tutor");
      expect((await pedir("modelo-inventado")).status).toBe(400);
      expect((await pedir(3)).status).toBe(400);
      expect(gravar).not.toHaveBeenCalled();
    });
  });
});
