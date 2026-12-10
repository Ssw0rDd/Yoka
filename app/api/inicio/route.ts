import { auth } from "@/auth";
import { adminAutorizado } from "@/lib/admin/acesso";
import { freioBloqueio } from "@/lib/api/bloqueio";
import { muitos, semSessao } from "@/lib/api/http";
import { freioManutencao } from "@/lib/api/manutencao";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { perfilVazio } from "@/lib/diario/perfil";
import { permitir } from "@/lib/limite";
import { diaEmSaoPaulo } from "@/lib/planos/planos";
import { ofensivaCurta } from "@/lib/preparo/ofensiva";
import { planoAceitaEmail } from "@/lib/rotina/lembrete";
import { smtpPronto } from "@/lib/rotina/smtp";
import { modeloEfetivo, modelosPublicos } from "@/lib/tutor/modelos";

export async function GET() {
  const sessao = await auth();
  const userId = sessao?.user?.id;
  if (!userId) return semSessao();
  const bloqueio = await freioBloqueio(userId);
  if (bloqueio) return bloqueio;
  const manutencao = await freioManutencao(userId);
  if (manutencao) return manutencao;
  if (!permitir(`inicio-${userId}`, 120)) return muitos("Muitas consultas seguidas. Espere um minuto.");

  return operacaoDoUsuario(userId, async () => {
    const atual = await auth();
    if (atual?.user?.id !== userId) return semSessao();
    const diario = await diarioAtual();
    const plano = diario.planoDe(userId);
    const anuncio = diario.anuncioAtual();
    const recado = diario.recadoDe(userId);
    const perfil = diario.lerPerfil(userId) ?? perfilVazio();
    const desligados = diario.modelosDesligadosAtuais();

    return Response.json({
      usuario: {
        id: userId,
        nome: atual.user.name ?? "Você",
        email: atual.user.email ?? "",
        admin: adminAutorizado(atual.user.email, userId),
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
    }, { headers: { "Cache-Control": "private, no-store" } });
  });
}
