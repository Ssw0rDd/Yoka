import { diarioAtual } from "@/lib/diario/arquivo";
import { corpoComTeto, falha } from "@/lib/api/http";
import { operacaoDoPainel } from "@/lib/diario/operacao-usuario";
import { assinaturaConfere, lerEventoPago } from "@/lib/planos/zpay";
import { permitir } from "@/lib/limite";

export async function POST(req: Request) {
  const segredo = process.env.ZPAY_WEBHOOK_SECRET;
  if (!segredo) return falha(503, "MODELO_INDISPONIVEL", "O webhook ainda não está configurado.");
  const limitado = await corpoComTeto(req, 65_536);
  if (!limitado) return falha(413, "PEDIDO_INVALIDO", "Corpo grande demais.");
  const corpo = await limitado.text();
  const carimbo = req.headers.get("x-zpay-timestamp") ?? "";
  const assinatura = req.headers.get("x-zpay-signature") ?? "";
  if (!assinaturaConfere(segredo, carimbo, corpo, assinatura)) {
    if (permitir("webhook-recusado", 3)) {
      try {
        const diario = await diarioAtual();
        diario.registrarLog("webhook-recusado", "assinatura");
        await diario.garantirGravado();
      } catch { }
    }
    return falha(401, "NAO_AUTENTICADO", "Assinatura recusada.");
  }
  const evento = lerEventoPago(corpo);
  if (!evento) return Response.json({ ok: true });
  return operacaoDoPainel(async () => {
    const diario = await diarioAtual();
    const resultado = diario.promover(evento.pistas, evento.eventoId, evento.valorCentavos);
    if (resultado === "ausente") return falha(503, "MODELO_INDISPONIVEL", "O pagamento chegou antes do checkout.");
    if (resultado === "promovido") {
      try {
        await diario.garantirGravado();
        diario.confirmarPromocao();
      } catch {
        diario.reverterPromocao();
        return falha(503, "INTERNO", "Não consegui guardar o pagamento.");
      }
    }
    if (resultado === "valor") {
      try {
        await diario.garantirGravado();
        diario.confirmarValor();
      } catch {
        diario.reverterValor();
        return falha(503, "INTERNO", "Não consegui guardar a recusa do pagamento.");
      }
    }
    return Response.json({ ok: true });
  });
}
