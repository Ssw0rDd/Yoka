import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  usuarioId: vi.fn(async (): Promise<string | null> => "ana"),
  freioBloqueio: vi.fn(async (): Promise<Response | null> => null),
  freioManutencao: vi.fn(async (): Promise<Response | null> => null),
  processarLembrete: vi.fn(async (): Promise<"enviado" | "ignorado" | "falhou"> => "enviado"),
}));

vi.mock("@/lib/identidade/sessao", () => ({ usuarioId: mocks.usuarioId }));
vi.mock("@/lib/api/bloqueio", () => ({ freioBloqueio: mocks.freioBloqueio }));
vi.mock("@/lib/api/manutencao", () => ({ freioManutencao: mocks.freioManutencao }));
vi.mock("@/lib/limite", () => ({ permitir: () => true }));
vi.mock("@/lib/rotina/processar", () => ({ processarLembrete: mocks.processarLembrete }));

import { POST } from "./route";

describe("gatilho de visita do lembrete", () => {
  beforeEach(() => {
    mocks.usuarioId.mockReset().mockResolvedValue("ana");
    mocks.freioBloqueio.mockReset().mockResolvedValue(null);
    mocks.freioManutencao.mockReset().mockResolvedValue(null);
    mocks.processarLembrete.mockReset().mockResolvedValue("enviado");
  });

  it("exige sessão e revalida a mesma conta antes da entrega", async () => {
    mocks.usuarioId.mockResolvedValueOnce(null);
    expect((await POST()).status).toBe(401);
    expect(mocks.processarLembrete).not.toHaveBeenCalled();

    const resposta = await POST();
    expect((await resposta.json() as { enviado: boolean }).enviado).toBe(true);
    expect(mocks.processarLembrete).toHaveBeenCalledWith("ana", expect.any(Function));
    const revalidar = mocks.processarLembrete.mock.calls[0]?.[1] as (() => Promise<boolean>) | undefined;
    expect(await revalidar?.()).toBe(true);
    mocks.usuarioId.mockResolvedValue(null);
    expect(await revalidar?.()).toBe(false);
  });

  it("respeita manutenção e pausa antes de processar", async () => {
    mocks.freioManutencao.mockResolvedValueOnce(new Response(null, { status: 503 }));
    expect((await POST()).status).toBe(503);
    mocks.freioBloqueio.mockResolvedValueOnce(new Response(null, { status: 403 }));
    expect((await POST()).status).toBe(403);
    expect(mocks.processarLembrete).not.toHaveBeenCalled();
  });

  it("não confirma envio ignorado e relata falha de gravação", async () => {
    mocks.processarLembrete.mockResolvedValueOnce("ignorado");
    expect((await (await POST()).json() as { enviado: boolean }).enviado).toBe(false);
    mocks.processarLembrete.mockRejectedValueOnce(new Error("disco"));
    expect((await POST()).status).toBe(503);
  });
});
