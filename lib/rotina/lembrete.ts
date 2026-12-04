import type { IdPlano } from "@/lib/planos/planos";
import { limparTextoRotina } from "./texto";

export const SEMANA_MS = 7 * 24 * 60 * 60 * 1000;

// Regras do recado semanal. Só o plano Tutor recebe e-mail; a rotina no site vale para todos.
export function planoAceitaEmail(plano: IdPlano) {
  return plano === "tutor";
}

export function avisoRotinaEmail(planoAlto: boolean, temSmtp: boolean) {
  if (!planoAlto) return "O recado semanal entra no plano Tutor. A rotina no site vale em qualquer plano.";
  if (!temSmtp) return "A rotina fica no site. O recado só sai quando o e-mail do servidor estiver pronto.";
  return "";
}

// Quem já consentiu sempre vê e pode desligar a chave, mesmo depois de sair do Tutor.
export function controleEmail(planoTutor: boolean, temSmtp: boolean, consentiu: boolean) {
  return {
    mostrar: planoTutor || consentiu,
    habilitado: consentiu || (planoTutor && temSmtp),
  };
}

export function deveEnviar(entrada: {
  rotinaEmail: boolean;
  rotinaEmailEm: number | null;
  rotinaEmailTentativaEm?: number | null;
  rotinaTexto: string;
  plano: IdPlano;
  agora?: number;
  smtp: boolean;
}) {
  if (!entrada.rotinaEmail) return false;
  if (!planoAceitaEmail(entrada.plano)) return false;
  if (!entrada.smtp) return false;
  if (!limparTextoRotina(entrada.rotinaTexto)) return false;
  const agora = entrada.agora ?? Date.now();
  const ultimoEnvio = entrada.rotinaEmailEm ?? 0;
  const ultimaTentativa = entrada.rotinaEmailTentativaEm ?? 0;
  // A tentativa conta como envio: uma falha de SMTP espera a semana em vez de repetir a cada hora.
  if (agora - Math.max(ultimoEnvio, ultimaTentativa) < SEMANA_MS) return false;
  return true;
}

export function montarCorreio(texto: string) {
  const estudo = limparTextoRotina(texto);
  return {
    assunto: "Sua rotina no Yoka",
    texto: [
      "O que você combinou estudar:",
      estudo,
      "",
      "Este recado não entra na sua conta. No Yoka, abra Configuração e a aba Rotina para mudar os dias ou desligar o e-mail.",
    ].join("\n"),
  };
}

// O recado não pode levar link de acesso; os testes conferem isso com esta função.
export function temLigacaoDeAcesso(texto: string) {
  return /https?:\/\/|\btoken=|\/entrar|magic.?link/i.test(texto);
}
