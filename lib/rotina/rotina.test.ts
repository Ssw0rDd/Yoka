import { afterEach, describe, expect, it } from "vitest";
import { diaDaSemana, limparDias, rotinaValeHoje } from "./dias";
import { definirTransporte, smtpPronto } from "./envio";
import { avisoRotinaEmail, controleEmail, deveEnviar, montarCorreio, planoAceitaEmail, SEMANA_MS, temLigacaoDeAcesso } from "./lembrete";
import { limparTextoRotina } from "./texto";

describe("rotina", () => {
  afterEach(() => {
    definirTransporte(null);
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_FROM;
  });

  it("ordena e limpa os dias", () => {
    expect(limparDias(["dom", "seg", "seg", "foo", 1])).toEqual(["seg", "dom"]);
  });

  it("corta o texto em 400 caracteres", () => {
    expect(limparTextoRotina(`  ${"a".repeat(420)}  `).length).toBe(400);
  });

  it("e-mail semanal só no plano Tutor", () => {
    expect(planoAceitaEmail("livre")).toBe(false);
    expect(planoAceitaEmail("estudo")).toBe(false);
    expect(planoAceitaEmail("foco")).toBe(false);
    expect(planoAceitaEmail("tutor")).toBe(true);
    expect(avisoRotinaEmail(false, true)).toContain("Tutor");
    expect(avisoRotinaEmail(false, true)).not.toContain("Foco e Tutor");
    expect(avisoRotinaEmail(true, false)).toContain("e-mail do servidor");
    expect(avisoRotinaEmail(true, true)).toBe("");
  });

  it("permite desligar consentimento antigo mesmo após downgrade ou falta de SMTP", () => {
    expect(controleEmail(false, true, true)).toEqual({ mostrar: true, habilitado: true });
    expect(controleEmail(false, false, true)).toEqual({ mostrar: true, habilitado: true });
    expect(controleEmail(false, true, false)).toEqual({ mostrar: false, habilitado: false });
    expect(controleEmail(true, false, false)).toEqual({ mostrar: true, habilitado: false });
    expect(controleEmail(true, true, false)).toEqual({ mostrar: true, habilitado: true });
  });

  it("espera sete dias entre envios", () => {
    const agora = Date.parse("2026-10-20T12:00:00.000Z");
    expect(deveEnviar({
      rotinaEmail: true,
      rotinaEmailEm: agora - SEMANA_MS + 1000,
      rotinaTexto: "história",
      plano: "tutor",
      agora,
      smtp: true,
    })).toBe(false);
    expect(deveEnviar({
      rotinaEmail: true,
      rotinaEmailEm: agora - SEMANA_MS,
      rotinaTexto: "história",
      plano: "tutor",
      agora,
      smtp: true,
    })).toBe(true);
    expect(deveEnviar({
      rotinaEmail: true,
      rotinaEmailEm: null,
      rotinaEmailTentativaEm: agora - SEMANA_MS + 1000,
      rotinaTexto: "história",
      plano: "tutor",
      agora,
      smtp: true,
    })).toBe(false);
  });

  it("não envia no Livre nem sem SMTP", () => {
    expect(deveEnviar({
      rotinaEmail: true, rotinaEmailEm: null, rotinaTexto: "química", plano: "livre", smtp: true,
    })).toBe(false);
    expect(deveEnviar({
      rotinaEmail: true, rotinaEmailEm: null, rotinaTexto: "química", plano: "tutor", smtp: false,
    })).toBe(false);
    expect(deveEnviar({
      rotinaEmail: true, rotinaEmailEm: null, rotinaTexto: "química", plano: "foco", smtp: true,
    })).toBe(false);
  });

  it("o corpo do lembrete não autentica", () => {
    const carta = montarCorreio("revisar células");
    expect(carta.texto).toContain("revisar células");
    expect(temLigacaoDeAcesso(carta.texto)).toBe(false);
    expect(temLigacaoDeAcesso(carta.assunto)).toBe(false);
  });

  it("smtpPronto exige remetente e host, sem imprimir senha", () => {
    process.env.SMTP_FROM = "rotina@yoka.local";
    expect(smtpPronto()).toBe(false);
    process.env.SMTP_HOST = "smtp.exemplo.local";
    expect(smtpPronto()).toBe(true);
    process.env.SMTP_PORT = "70000";
    expect(smtpPronto()).toBe(false);
    process.env.SMTP_PORT = "465";
    expect(smtpPronto()).toBe(true);
    delete process.env.SMTP_PORT;
  });

  it("segunda-feira em São Paulo conta como seg", () => {
    const segunda = Date.parse("2026-10-19T15:00:00.000Z");
    expect(diaDaSemana(segunda)).toBe("seg");
    expect(rotinaValeHoje(["seg"], segunda)).toBe(true);
    expect(rotinaValeHoje(["ter"], segunda)).toBe(false);
  });
});
