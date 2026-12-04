import { exigirAdmin } from "@/lib/admin/acesso";
import { aplicarLote, lerLote } from "@/lib/admin/lote";
import { comPainelAtual, comPessoas } from "@/lib/admin/operacao";
import { corpoJson, falha, invalido } from "@/lib/api/http";
import { permitir } from "@/lib/limite";

// Mesma ação para até 100 pessoas. Valida tudo antes, aplica item a item, grava uma vez
// e desfaz o lote inteiro se o disco falhar. Cada pessoa alterada tem a sua linha de auditoria.
export async function POST(req: Request) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  if (!permitir(`admin-${acesso.userId}`, 30)) return invalido("Muitas ações seguidas. Espere um minuto.");
  const pedido = lerLote(await corpoJson(req));
  if (typeof pedido === "string") return invalido(pedido);
  return comPainelAtual(acesso, async (atual) => comPessoas(pedido.ids, async () => {
    const { diario } = atual;
    const desfazerPainel = diario.prepararReversaoPainel();
    const desfazerPessoas = pedido.ids.map((id) => diario.prepararReversao(id));
    const resultados = aplicarLote(diario, pedido, atual.userId);
    const ok = resultados.filter((item) => item.status === "ok").length;
    if (ok > 0) {
      try {
        await diario.garantirGravado();
      } catch {
        for (const desfazer of desfazerPessoas.reverse()) desfazer();
        desfazerPainel();
        return falha(503, "INTERNO", "Não consegui guardar o lote. Nada foi alterado.");
      }
    }
    return Response.json({
      resultados,
      ok,
      puladas: resultados.filter((item) => item.status === "pulada").length,
      erros: resultados.filter((item) => item.status === "erro").length,
    });
  }));
}
