import { exigirAdmin } from "@/lib/admin/acesso";
import { comPainelAtual } from "@/lib/admin/operacao";
import { corpoComTeto, falha, invalido, muitos } from "@/lib/api/http";
import { permitir } from "@/lib/limite";

// Troca o indicador de "pensando" do tutor para todo mundo: barras ou pontos, e o ritmo da animação.
export async function PUT(req: Request) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  if (!permitir(`admin-${acesso.userId}`, 30)) return muitos("Muitas ações seguidas. Espere um minuto.");
  const limitado = await corpoComTeto(req, 2048);
  if (!limitado) return falha(413, "PEDIDO_INVALIDO", "A configuração ficou grande demais.");
  const atividade = await limitado.json().catch(() => null);
  return comPainelAtual(acesso, async (atual) => {
    // Retrato do estado do painel; desfazer() volta a ele se o disco falhar.
    const desfazer = atual.diario.prepararReversaoPainel();
    if (!atual.diario.definirAtividadeVisual(atividade, atual.userId)) {
      return invalido("Escolha um indicador e um ritmo disponíveis.");
    }
    try {
      await atual.diario.garantirGravado();
    } catch {
      desfazer();
      return falha(503, "INTERNO", "Não consegui guardar a alteração.");
    }
    return Response.json({ atividadeVisual: atual.diario.atividadeVisualAtual() });
  });
}
