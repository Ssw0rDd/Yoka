import { adminAutorizado } from "@/lib/admin/emails";
import { manutencaoAtiva } from "@/lib/admin/manutencao";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoPainel, operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { emailLimpo } from "@/lib/identidade/conta";
import { enviarCorreio, smtpPronto } from "./envio";
import { deveEnviar, montarCorreio } from "./lembrete";

export type ResultadoLembrete = "enviado" | "ignorado" | "falhou";

// Decide e envia o recado semanal de uma pessoa. Usado pelo agendador e pela rota /api/rotina/lembrete;
// a rota passa autorizar para reconferir a sessão já dentro da fila.
export function processarLembrete(
  userId: string,
  autorizar?: () => Promise<boolean>,
): Promise<ResultadoLembrete> {
  if (!userId) return Promise.resolve("ignorado");
  // Nas duas filas: uma ação da equipe ou uma exclusão de conta não cruza com o envio.
  return operacaoDoPainel(() => operacaoDoUsuario(userId, async () => {
    if (autorizar && !await autorizar()) return "ignorado";
    const diario = await diarioAtual();
    const pessoa = diario.pessoaExistente(userId);
    if (!pessoa || diario.bloqueioDe(userId)) return "ignorado";
    // Em manutenção só a equipe recebe.
    if (manutencaoAtiva(diario.manutencaoAtual()) && !adminAutorizado(pessoa.email, userId)) return "ignorado";
    const perfil = diario.lerPerfil(userId);
    const agora = Date.now();
    if (!deveEnviar({
      rotinaEmail: perfil.rotinaEmail,
      rotinaEmailEm: perfil.rotinaEmailEm,
      rotinaEmailTentativaEm: perfil.rotinaEmailTentativaEm,
      rotinaTexto: perfil.rotinaTexto,
      plano: diario.planoDe(userId, agora).id,
      agora,
      smtp: smtpPronto(),
    })) return "ignorado";
    const para = emailLimpo(pessoa.email);
    if (!para) return "ignorado";

    // A reserva durável vem antes do SMTP: uma queda após a entrega não repete o recado.
    await diario.gravarPerfilConfirmado(userId, { ...perfil, rotinaEmailTentativaEm: agora });
    const carta = montarCorreio(perfil.rotinaTexto);
    if (!await enviarCorreio(para, carta.assunto, carta.texto)) return "falhou";
    await diario.gravarPerfilConfirmado(userId, { ...diario.lerPerfil(userId), rotinaEmailEm: agora });
    return "enviado";
  }));
}
