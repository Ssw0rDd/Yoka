import { diarioAtual } from "@/lib/diario/arquivo";
import { apagarFoto, gravarFoto, lerFoto } from "@/lib/diario/foto";
import { apagarImagensDoUsuario } from "@/lib/diario/imagens";
import { apagarProvasDoUsuario } from "@/lib/simulado/arquivo-prova";
import { pararGeracoesDe } from "@/lib/simulado/provas-pessoais";
import { falha, semSessao, muitos } from "@/lib/api/http";
import { usuarioId } from "@/lib/identidade/sessao";
import { permitir } from "@/lib/limite";
import { operacaoDoPainel, operacaoDoUsuario } from "@/lib/diario/operacao-usuario";

export async function DELETE() {
  const userId = await usuarioId();
  if (!userId) return semSessao();
  if (!permitir(`excluir-conta-${userId}`, 3)) return muitos("Espere um minuto antes de tentar novamente.");
  return operacaoDoPainel(() => operacaoDoUsuario(userId, async () => {
    if (await usuarioId() !== userId) return semSessao();
    const diario = await diarioAtual();
    const foto = await lerFoto(userId);
    try {
      await apagarFoto(userId);
      await diario.excluirUsuario(userId);
    } catch {
      if (foto) {
        try { await gravarFoto(userId, foto.bytes); } catch { }
      }
      return falha(503, "INTERNO", "Não consegui excluir a conta. Tente de novo.");
    }
    pararGeracoesDe(userId);
    await apagarImagensDoUsuario(userId).catch(() => {});
    await apagarProvasDoUsuario(userId).catch(() => {});
    return new Response(null, { status: 204 });
  }));
}
