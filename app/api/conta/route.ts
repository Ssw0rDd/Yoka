import { diarioAtual } from "@/lib/diario/arquivo";
import { apagarFoto, gravarFoto, lerFoto } from "@/lib/diario/foto";
import { apagarImagensDoUsuario } from "@/lib/diario/imagens";
import { falha, semSessao, muitos } from "@/lib/api/http";
import { usuarioId } from "@/lib/identidade/sessao";
import { permitir } from "@/lib/limite";
import { operacaoDoPainel, operacaoDoUsuario } from "@/lib/diario/operacao-usuario";

// Exclusão da própria conta, com foto e dados.
export async function DELETE() {
  const userId = await usuarioId();
  if (!userId) return semSessao();
  if (!permitir(`excluir-conta-${userId}`, 3)) return muitos("Espere um minuto antes de tentar novamente.");
  // Passa pelas duas filas para nenhuma gravação do painel ou da pessoa recriar dados depois da exclusão.
  return operacaoDoPainel(() => operacaoDoUsuario(userId, async () => {
    if (await usuarioId() !== userId) return semSessao();
    const diario = await diarioAtual();
    const foto = await lerFoto(userId);
    try {
      await apagarFoto(userId);
      await diario.excluirUsuario(userId);
    } catch {
      // Se a exclusão falhou, devolve a foto que já tinha sido apagada.
      if (foto) {
        try { await gravarFoto(userId, foto.bytes); } catch { /* A exclusão permanece sem confirmação. */ }
      }
      return falha(503, "INTERNO", "Não consegui excluir a conta. Tente de novo.");
    }
    // Imagens dos chats saem depois da conta: se a exclusão falhasse, elas continuariam valendo.
    await apagarImagensDoUsuario(userId).catch(() => {});
    return new Response(null, { status: 204 });
  }));
}
