import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(async (): Promise<{ user: { id: string } } | null> => ({ user: { id: "ana" } })),
  bloqueioDe: vi.fn(),
  pessoaExistente: vi.fn((): { plano: string; planoAte: string | null } | null => ({ plano: "livre", planoAte: null })),
  pessoaDe: vi.fn(() => ({ plano: "livre", planoAte: null })),
  planoDe: vi.fn(() => ({ id: "livre", perguntasDia: 3 })),
  restantes: vi.fn(() => 3),
  precoCobrado: vi.fn((id: string) => id === "foco" ? 3510 : 0),
  descontoDe: vi.fn((id: string) => id === "foco" ? 10 : 0),
  checkoutsDoUsuario: vi.fn(() => [{ id: "pag-1", plano: "foco", criadoEm: "2026-11-14T12:00:00.000Z" }]),
}));

vi.mock("@/auth", () => ({
  auth: mocks.auth,
}));

vi.mock("@/lib/diario/arquivo", () => ({
  diarioAtual: vi.fn(async () => ({
    bloqueioDe: mocks.bloqueioDe,
    pessoaExistente: mocks.pessoaExistente,
    pessoaDe: mocks.pessoaDe,
    planoDe: mocks.planoDe,
    restantes: mocks.restantes,
    tetoDoDia: () => 3,
    precoCobrado: mocks.precoCobrado,
    descontoDe: mocks.descontoDe,
    checkoutsDoUsuario: mocks.checkoutsDoUsuario,
  })),
}));

import { GET } from "./route";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";

describe("consulta do plano", () => {
  beforeEach(() => {
    mocks.auth.mockReset().mockResolvedValue({ user: { id: "ana" } });
    mocks.bloqueioDe.mockReset();
    mocks.pessoaExistente.mockReset().mockReturnValue({ plano: "livre", planoAte: null });
    mocks.pessoaDe.mockClear();
    mocks.planoDe.mockClear();
    mocks.restantes.mockClear();
    mocks.precoCobrado.mockClear();
    mocks.descontoDe.mockClear();
    mocks.checkoutsDoUsuario.mockClear();
  });

  it("entrega preço final, desconto, capacidades e pagamentos da própria conta", async () => {
    const resposta = await GET();
    const corpo = await resposta.json();

    expect(resposta.status).toBe(200);
    expect(corpo.atual).toBe("livre");
    expect(corpo.teto).toBe(3);
    expect(corpo.pendentes).toEqual([{ id: "pag-1", plano: "foco", criadoEm: "2026-11-14T12:00:00.000Z" }]);
    expect(corpo.opcoes.find((item: { id: string }) => item.id === "foco")).toEqual({
      id: "foco", nome: "Foco", precoCentavos: 3900, perguntasDia: 80,
      resumo: "Oitenta perguntas, playground, figuras e prioridade.",
      precoFinal: 3510, desconto: 10, playground: true, figuras: true, voz: false, prioridade: 1,
      inclui: ["80 perguntas por dia", "Playground", "Figuras", "Prioridade na fila"],
    });
  });

  it("recusa a conta pausada com o mesmo aviso da tela", async () => {
    mocks.bloqueioDe.mockReturnValue({ motivo: "Fora do combinado", ate: null });
    const resposta = await GET();
    expect(resposta.status).toBe(403);
    await expect(resposta.json()).resolves.toEqual({
      error: {
        code: "BLOQUEIO",
        message: "A equipe bloqueou sua conta. Motivo: Fora do combinado",
        motivo: "Fora do combinado",
        ate: null,
      },
    });
  });

  it("não recria dados se a conta foi excluída enquanto a leitura aguardava", async () => {
    let entrou!: () => void;
    let liberar!: () => void;
    const iniciou = new Promise<void>((resolver) => { entrou = resolver; });
    const esperando = new Promise<void>((resolver) => { liberar = resolver; });
    const exclusao = operacaoDoUsuario("ana", async () => { entrou(); await esperando; });
    await iniciou;
    mocks.auth.mockResolvedValueOnce({ user: { id: "ana" } }).mockResolvedValueOnce(null);
    mocks.pessoaExistente.mockReturnValue(null);

    const leitura = GET();
    liberar();
    await exclusao;
    expect((await leitura).status).toBe(401);
    expect(mocks.pessoaDe).not.toHaveBeenCalled();
  });

  it("recusa uma sessão que aponta para pessoa inexistente", async () => {
    mocks.pessoaExistente.mockReturnValue(null);
    expect((await GET()).status).toBe(401);
    expect(mocks.pessoaDe).not.toHaveBeenCalled();
  });
});
