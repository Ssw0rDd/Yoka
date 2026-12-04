import { z } from "zod";
import { exigirAdmin } from "@/lib/admin/acesso";
import { comPainelAtual } from "@/lib/admin/operacao";
import { JANELA_USO_MS, painelDeModelos } from "@/lib/admin/uso-modelos";
import { corpoComTeto, falha, invalido, muitos } from "@/lib/api/http";
import { permitir } from "@/lib/limite";
import { MODELO_BASE, MODELOS, type IdModelo } from "@/lib/tutor/modelos";

const SEM_CACHE = { "Cache-Control": "private, no-store" };

const pedidoSchema = z.object({
  id: z.enum(MODELOS.map((modelo) => modelo.id) as [IdModelo, ...IdModelo[]]),
  ligado: z.boolean(),
});

function resposta(diario: Extract<Awaited<ReturnType<typeof exigirAdmin>>, { ok: true }>["diario"], agora = Date.now()) {
  const registros = diario.registrosDoTipo("modelo", agora - JANELA_USO_MS);
  return Response.json({ modelos: painelDeModelos(diario.modelosDesligadosAtuais(), registros) }, { headers: SEM_CACHE });
}

// Níveis de modelo, ligados ou não, e o uso dos últimos 7 dias (registros "modelo").
export async function GET() {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  return resposta(acesso.diario);
}

// Liga ou desliga um nível. O Yoka Leve é a base de todo plano e não desliga.
export async function PATCH(req: Request) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  if (!permitir(`admin-${acesso.userId}`, 30)) return muitos("Muitas ações seguidas. Espere um minuto.");
  const limitado = await corpoComTeto(req, 1024);
  if (!limitado) return falha(413, "PEDIDO_INVALIDO", "O pedido ficou grande demais.");
  const pedido = pedidoSchema.safeParse(await limitado.json().catch(() => null));
  if (!pedido.success) return invalido("Escolha um modelo e diga se fica ligado.");
  if (pedido.data.id === MODELO_BASE && !pedido.data.ligado) {
    return falha(409, "CONFLITO", "O Yoka Leve é a base de todos os planos e fica sempre ligado.");
  }
  return comPainelAtual(acesso, async (atual) => {
    const desfazer = atual.diario.prepararReversaoPainel();
    atual.diario.definirModeloLigado(pedido.data.id, pedido.data.ligado, atual.userId);
    try {
      await atual.diario.garantirGravado();
    } catch {
      desfazer();
      return falha(503, "INTERNO", "Não consegui guardar a alteração.");
    }
    return resposta(atual.diario);
  });
}
