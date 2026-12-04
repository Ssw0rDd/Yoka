import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  diarioAtual: vi.fn(),
  freioBloqueio: vi.fn(),
  freioManutencao: vi.fn(),
  permitir: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/diario/arquivo", () => ({ diarioAtual: mocks.diarioAtual }));
vi.mock("@/lib/api/bloqueio", () => ({ freioBloqueio: mocks.freioBloqueio }));
vi.mock("@/lib/api/manutencao", () => ({ freioManutencao: mocks.freioManutencao }));
vi.mock("@/lib/limite", () => ({ permitir: mocks.permitir }));

import { GET } from "./route";

beforeEach(() => {
  mocks.auth.mockReset().mockResolvedValue({ user: { id: "u1", name: "Ana", email: "ana@exemplo.com" } });
  mocks.diarioAtual.mockReset().mockResolvedValue({
    listar: () => [{ id: "c1", title: "Átomos", updatedAt: "2026-11-14T12:00:00Z", lembrete: "", temMemoria: false }],
    lerPerfil: () => ({ nome: "Ana", tema: "escuro" }),
    planoDe: () => ({ id: "estudo", nome: "Estudo", voz: false }),
    restantes: () => 4,
    tetoDoDia: () => 30,
    anuncioAtual: () => null,
    recadoDe: () => null,
    mensagensEsperaAtuais: () => [],
    atividadeVisualAtual: () => null,
    modelosDesligadosAtuais: () => [],
  });
  mocks.freioBloqueio.mockReset().mockResolvedValue(null);
  mocks.freioManutencao.mockReset().mockResolvedValue(null);
  mocks.permitir.mockReset().mockReturnValue(true);
});

describe("início do cliente", () => {
  it("exige sessão antes de ler dados privados", async () => {
    mocks.auth.mockResolvedValue(null);
    const resposta = await GET();
    expect(resposta.status).toBe(401);
    expect(mocks.diarioAtual).not.toHaveBeenCalled();
  });

  it("entrega o estado inicial da própria conta sem cache", async () => {
    const resposta = await GET();
    const corpo = await resposta.json();
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("cache-control")).toBe("private, no-store");
    expect(corpo.usuario).toEqual({ id: "u1", nome: "Ana", email: "ana@exemplo.com", admin: false });
    expect(corpo.chats).toEqual([{ id: "c1", title: "Átomos", updatedAt: "2026-11-14T12:00:00Z", lembrete: "", temMemoria: false }]);
    expect(corpo.plano).toEqual({ id: "estudo", nome: "Estudo", restantes: 4, teto: 30, voz: false, emailSemanal: false });
    expect(corpo.perfil).toEqual({ nome: "Ana", tema: "escuro" });
    expect(corpo).not.toHaveProperty("senha");
    // Estudo libera Leve e Ágil; sem escolha no perfil, vale o melhor liberado.
    expect(corpo.modelo).toBe("yoka-agil");
    expect(corpo.modelos.map((modelo: { id: string; liberado: boolean; ligado: boolean }) => [modelo.id, modelo.liberado, modelo.ligado])).toEqual([
      ["yoka-leve", true, true],
      ["yoka-agil", true, true],
      ["yoka-pro", false, true],
      ["yoka-max", false, true],
    ]);
  });

  it("escolha acima do plano (plano rebaixado) ou nível desligado cai para o melhor disponível", async () => {
    mocks.diarioAtual.mockResolvedValue({
      listar: () => [],
      lerPerfil: () => ({ nome: "Ana", modelo: "yoka-max" }),
      planoDe: () => ({ id: "foco", nome: "Foco", voz: false }),
      restantes: () => 4,
      tetoDoDia: () => 30,
    tetoDoDia: () => 30,
      anuncioAtual: () => null,
      recadoDe: () => null,
      mensagensEsperaAtuais: () => [],
      atividadeVisualAtual: () => null,
      modelosDesligadosAtuais: () => ["yoka-pro"],
    });
    const corpo = await (await GET()).json();
    expect(corpo.modelo).toBe("yoka-agil");
    expect(corpo.modelos.find((modelo: { id: string }) => modelo.id === "yoka-pro")).toMatchObject({ liberado: true, ligado: false });
  });
});
