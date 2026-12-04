import { exigirAdmin } from "@/lib/admin/acesso";
import { resetPorEmailPronto } from "@/lib/admin/senha";

const SEMANA_MS = 7 * 86_400_000;

// Resumo do painel. Listas grandes (pessoas, registros, auditoria) têm rotas paginadas próprias.
export async function GET() {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  const { diario } = acesso;
  const pagamentos = diario.listarPagamentos();
  const auditoria = diario.listarAuditoria();
  const ids = new Set<string>();
  for (const pagamento of pagamentos) ids.add(pagamento.userId);
  for (const item of auditoria) {
    ids.add(item.adminId);
    ids.add(item.alvo.split(":")[0] ?? item.alvo);
  }
  return Response.json({
    pagamentos,
    auditoria,
    nomes: diario.nomesDe(ids),
    anuncio: diario.anuncioAtual(),
    visao: diario.visao(),
    precos: diario.precos(),
    mensagensEspera: diario.mensagensEsperaAtuais(),
    atividadeVisual: diario.atividadeVisualAtual(),
    manutencao: diario.manutencaoAtual(),
    registrosPorTipo: diario.contarRegistros(Date.now() - SEMANA_MS),
    // Só um sim/não: o painel desliga o botão de redefinição quando não há SMTP.
    servicos: { emailReset: resetPorEmailPronto() },
  }, { headers: { "Cache-Control": "private, no-store" } });
}
