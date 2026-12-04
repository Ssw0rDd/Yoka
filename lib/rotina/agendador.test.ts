import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  diarioAtual: vi.fn(),
  processarLembrete: vi.fn(async (): Promise<"enviado" | "ignorado" | "falhou"> => "enviado"),
  smtpPronto: vi.fn(() => true),
}));

vi.mock("@/lib/diario/arquivo", () => ({ diarioAtual: mocks.diarioAtual }));
vi.mock("./processar", () => ({ processarLembrete: mocks.processarLembrete }));
vi.mock("./envio", () => ({ smtpPronto: mocks.smtpPronto }));

import { iniciarAgendador, pararAgendador } from "./agendador";

describe("agendador da rotina", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.diarioAtual.mockReset().mockResolvedValue({ idsComRotinaEmail: () => ["ana", "bia"] });
    mocks.processarLembrete.mockReset().mockResolvedValue("enviado");
    mocks.smtpPronto.mockReset().mockReturnValue(true);
  });

  afterEach(() => {
    pararAgendador();
    vi.useRealTimers();
  });

  it("espera um minuto, inicia uma vez e repete após uma hora", async () => {
    expect(iniciarAgendador()).toBe(true);
    expect(iniciarAgendador()).toBe(false);
    await vi.advanceTimersByTimeAsync(59_999);
    expect(mocks.diarioAtual).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(mocks.processarLembrete.mock.calls.map(([id]) => id)).toEqual(["ana", "bia"]);
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(mocks.processarLembrete.mock.calls.map(([id]) => id)).toEqual(["ana", "bia", "ana", "bia"]);
  });

  it("não lê o caderno sem SMTP e continua verificando no próximo horário", async () => {
    mocks.smtpPronto.mockReturnValueOnce(false).mockReturnValue(true);
    iniciarAgendador();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mocks.diarioAtual).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(mocks.diarioAtual).toHaveBeenCalledOnce();
  });

  it("uma falha individual não impede as outras pessoas", async () => {
    mocks.processarLembrete.mockRejectedValueOnce(new Error("disco"));
    const avisar = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      iniciarAgendador();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(mocks.processarLembrete.mock.calls.map(([id]) => id)).toEqual(["ana", "bia"]);
      expect(avisar).toHaveBeenCalledOnce();
      expect(avisar.mock.calls[0]).toEqual(["[rotina] Não consegui processar um lembrete."]);
    } finally {
      avisar.mockRestore();
    }
  });

  it("registra falha de SMTP sem expor endereço ou conteúdo", async () => {
    mocks.processarLembrete.mockResolvedValueOnce("falhou");
    const avisar = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      iniciarAgendador();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(avisar).toHaveBeenCalledWith("[rotina] O servidor de e-mail não confirmou um lembrete.");
    } finally {
      avisar.mockRestore();
    }
  });

  it("parar cancela a próxima passagem", async () => {
    iniciarAgendador();
    pararAgendador();
    await vi.advanceTimersByTimeAsync(2 * 60 * 60_000);
    expect(mocks.diarioAtual).not.toHaveBeenCalled();
  });

  it("não sobrepõe passagens ao parar e iniciar durante um envio lento", async () => {
    let liberar!: () => void;
    mocks.processarLembrete.mockImplementationOnce(() => new Promise((resolver) => {
      liberar = () => resolver("enviado");
    }));
    iniciarAgendador();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mocks.processarLembrete).toHaveBeenCalledTimes(1);
    pararAgendador();
    expect(iniciarAgendador()).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mocks.diarioAtual).toHaveBeenCalledOnce();
    liberar();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(mocks.diarioAtual).toHaveBeenCalledTimes(2);
  });
});
