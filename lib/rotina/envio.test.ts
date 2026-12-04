import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  sendMail: vi.fn(async () => ({})),
  createTransport: vi.fn(),
}));
vi.mock("smtp-nodemailer", () => ({ default: { createTransport: mocks.createTransport } }));

import { definirTransporte, enviarCorreio } from "./envio";

describe("transporte SMTP", () => {
  beforeEach(() => {
    vi.stubEnv("SMTP_HOST", "smtp.exemplo.local");
    vi.stubEnv("SMTP_FROM", "rotina@yoka.local");
    vi.stubEnv("SMTP_PORT", "587");
    mocks.sendMail.mockClear();
    mocks.createTransport.mockReset().mockReturnValue({ sendMail: mocks.sendMail });
    definirTransporte(null);
  });

  afterEach(() => {
    definirTransporte(null);
    vi.unstubAllEnvs();
  });

  it("YOKA_SMTP_BLOQUEADO=1 não envia nada, mesmo com SMTP preenchido", async () => {
    vi.stubEnv("YOKA_SMTP_BLOQUEADO", "1");
    expect(await enviarCorreio("ana@escola.test", "Sua rotina", "Revisar células")).toBe(false);
    expect(mocks.createTransport).not.toHaveBeenCalled();
  });

  it("entrega texto com STARTTLS obrigatório na porta 587", async () => {
    expect(await enviarCorreio("ana@escola.test", "Sua rotina", "Revisar células")).toBe(true);
    expect(mocks.createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: "smtp.exemplo.local", port: 587, secure: false, requireTLS: true,
      disableFileAccess: true, disableUrlAccess: true,
    }));
    expect(mocks.sendMail).toHaveBeenCalledWith({
      from: "rotina@yoka.local", to: "ana@escola.test", subject: "Sua rotina", text: "Revisar células",
    });
  });

  it("usa TLS desde o início na porta 465 e recusa porta inválida", async () => {
    vi.stubEnv("SMTP_PORT", "465");
    expect(await enviarCorreio("ana@escola.test", "Rotina", "Texto")).toBe(true);
    expect(mocks.createTransport).toHaveBeenCalledWith(expect.objectContaining({ secure: true, requireTLS: false }));
    vi.stubEnv("SMTP_PORT", "70000");
    expect(await enviarCorreio("ana@escola.test", "Rotina", "Texto")).toBe(false);
    expect(mocks.createTransport).toHaveBeenCalledTimes(1);
  });
});
