import { adminAutorizado } from "@/lib/admin/acesso";
import type { DiarioArquivo } from "@/lib/diario/arquivo";
import { perfilVazio } from "@/lib/diario/perfil";
import { diaEmSaoPaulo } from "@/lib/planos/planos";
import { ofensivaCurta } from "@/lib/preparo/ofensiva";
import { planoAceitaEmail } from "@/lib/rotina/lembrete";
import { smtpPronto } from "@/lib/rotina/smtp";
import { modeloEfetivo, modelosPublicos } from "@/lib/tutor/modelos";
import type { Inicio } from "./contrato";

type Sessao = { user?: { name?: string | null; email?: string | null } | null };

export function montarInicio(diario: DiarioArquivo, userId: string, sessao: Sessao | null): Inicio {
  const plano = diario.planoDe(userId);
  const anuncio = diario.anuncioAtual();
  const recado = diario.recadoDe(userId);
  const perfil = diario.lerPerfil(userId) ?? perfilVazio();
  const desligados = diario.modelosDesligadosAtuais();
  return {
    usuario: {
      id: userId,
      nome: sessao?.user?.name ?? "Você",
      email: sessao?.user?.email ?? "",
      admin: adminAutorizado(sessao?.user?.email, userId),
    },
    chats: diario.listar(userId),
    perfil,
    plano: {
      id: plano.id,
      nome: plano.nome,
      restantes: diario.restantes(userId),
      teto: diario.tetoDoDia(userId),
      voz: plano.voz,
      emailSemanal: planoAceitaEmail(plano.id),
      liberado: diario.liberacaoAtual().tutorParaTodos,
    },
    smtpConfigurado: smtpPronto(),
    anuncio: anuncio ? { id: anuncio.id, texto: anuncio.texto, nivel: anuncio.nivel } : null,
    recado: recado ? { id: recado.id, texto: recado.texto, nivel: recado.nivel } : null,
    mensagensEspera: diario.mensagensEsperaAtuais(),
    atividadeVisual: diario.atividadeVisualAtual(),
    modelos: modelosPublicos(plano.id, desligados),
    modelo: modeloEfetivo(perfil.modelo, plano.id, desligados),
    ofensiva: ofensivaCurta(diario.preparoAtual().dias[userId] ?? [], diaEmSaoPaulo()),
  };
}
