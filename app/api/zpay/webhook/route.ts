import { diarioAtual } from "@/lib/diario/arquivo";
import { corpoComTeto, falha } from "@/lib/api/http";
import { operacaoDoPainel } from "@/lib/diario/operacao-usuario";
import { assinaturaConfere, lerEventoPago } from "@/lib/planos/zpay";
import { permitir } from "@/lib/limite";

// Webhook da ZPay. Só pagamento confirmado mexe no plano; outros eventos recebem 200 e são ignorados.
export async function POST(req: Request) {
  const segredo = process.env.ZPAY_WEBHOOK_SECRET;
  if (!segredo) return falha(503, "MODELO_INDISPONIVEL", "O webhook ainda não está configurado.");
  const limitado = await corpoComTeto(req, 65_536);
  if (!limitado) return falha(413, "PEDIDO_INVALIDO", "Corpo grande demais.");
  const corpo = await limitado.text();
  const carimbo = req.headers.get("x-zpay-timestamp") ?? "";
  const assinatura = req.headers.get("x-zpay-signature") ?? "";
  // HMAC de `carimbo.corpo`, com folga no carimbo para barrar reenvio de evento velho.
  if (!assinaturaConfere(segredo, carimbo, corpo, assinatura)) {
    // Log de recusa com teto: uma enxurrada de assinaturas erradas não enche o diário.
    if (permitir("webhook-recusado", 3)) {
      try {
        const diario = await diarioAtual();
        diario.registrarLog("webhook-recusado", "assinatura");
        await diario.garantirGravado();
      } catch { /* A recusa do pagamento independe da gravação do log. */ }
    }
    return falha(401, "NAO_AUTENTICADO", "Assinatura recusada.");
  }
  const evento = lerEventoPago(corpo);
  if (!evento) return Response.json({ ok: true });
  return operacaoDoPainel(async () => {
    const diario = await diarioAtual();
    const resultado = diario.promover(evento.pistas, evento.eventoId, evento.valorCentavos);
    // Sem checkout não há a quem dar o plano; o erro deixa o provedor reenviar.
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
    // Valor diferente do checkout: guarda só o ID do evento, para não reprocessar, e não promove.
    if (resultado === "valor") {
      try {
        await diario.garantirGravado();
        diario.confirmarValor();
      } catch {
        diario.reverterValor();
        return falha(503, "INTERNO", "Não consegui guardar a recusa do pagamento.");
      }
    }
    // Evento repetido também cai aqui: 200 sem mexer em nada.
    return Response.json({ ok: true });
  });
}
