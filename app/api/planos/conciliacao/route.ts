import { auth } from "@/auth";
import { freioBloqueio } from "@/lib/api/bloqueio";
import { freioManutencao } from "@/lib/api/manutencao";
import { corpoComTeto, falha, invalido, muitos, naoEncontrado, semSessao } from "@/lib/api/http";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoPainel, operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { permitir } from "@/lib/limite";
import { consultarCheckout } from "@/lib/planos/zpay";

// Confere na ZPay um checkout da própria pessoa, para quando o webhook atrasar ou não chegar.
export async function POST(req: Request) {
  const sessao = await auth();
  const userId = sessao?.user?.id;
  if (!userId) return semSessao();
  const bloqueio = await freioBloqueio(userId);
  if (bloqueio) return bloqueio;
  const manutencao = await freioManutencao(userId);
  if (manutencao) return manutencao;
  if (!permitir(`conciliar-checkout-${userId}`, 5)) return muitos("Espere um minuto antes de verificar de novo.");
  const limitado = await corpoComTeto(req, 1_024);
  if (!limitado) return falha(413, "PEDIDO_INVALIDO", "Pedido grande demais.");
  const corpo = (await limitado.json().catch(() => null)) as { checkoutId?: unknown } | null;
  const id = corpo?.checkoutId;
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,80}$/.test(id)) return invalido("Checkout inválido.");
  const diario = await diarioAtual();
  const checkout = diario.checkoutDe(id);
  // Checkout que já não está aberto (ou é de outra pessoa): só diz se ela mesma já pagou.
  if (!checkout || checkout.userId !== userId) {
    return operacaoDoPainel(() => operacaoDoUsuario(userId, async () => {
      if ((await auth())?.user?.id !== userId) return semSessao();
      const bloqueioAtual = await freioBloqueio(userId);
      if (bloqueioAtual) return bloqueioAtual;
      const manutencaoAtual = await freioManutencao(userId);
      if (manutencaoAtual) return manutencaoAtual;
      return diario.checkoutPagoDoUsuario(id, userId)
        ? Response.json({ status: "paid" })
        : naoEncontrado("Pagamento");
    }));
  }
  const valorCheckout = checkout.valorCentavos;

  let situacao: Awaited<ReturnType<typeof consultarCheckout>>;
  try {
    situacao = await consultarCheckout(id);
  } catch {
    return falha(503, "MODELO_INDISPONIVEL", "Não consegui verificar o pagamento agora.");
  }
  const status = situacao.status;
  const valor = situacao.valorCentavos;
  // A consulta à ZPay fica fora da fila; dentro dela tudo é conferido de novo.
  const manutencaoDepoisDaConsulta = await freioManutencao(userId);
  if (manutencaoDepoisDaConsulta) return manutencaoDepoisDaConsulta;
  return operacaoDoPainel(() => operacaoDoUsuario(userId, async () => {
    if ((await auth())?.user?.id !== userId) return semSessao();
    const bloqueioAtual = await freioBloqueio(userId);
    if (bloqueioAtual) return bloqueioAtual;
    const manutencaoAtual = await freioManutencao(userId);
    if (manutencaoAtual) return manutencaoAtual;
    if (diario.checkoutPagoDoUsuario(id, userId)) return Response.json({ status: "paid" });
    const atual = diario.checkoutDe(id);
    if (!atual || atual.userId !== userId || atual.valorCentavos !== valorCheckout) {
      return falha(409, "CONFLITO", "Esse checkout mudou. Recarregue a página.");
    }
    if (status === "pending") return Response.json({ status });
    // Valor diferente do checkout nunca promove.
    if ((valor !== null && valor !== valorCheckout) || (status === "paid" && valor === null)) {
      return falha(409, "CONFLITO", "O valor informado pela Z.PAY não confere com o checkout.");
    }
    if (status === "expired" || status === "failed") {
      try {
        const resultado = await diario.marcarCheckoutEncerradoConfirmado(id, userId, status);
        if (resultado === "ausente") return falha(409, "CONFLITO", "Esse checkout mudou. Recarregue a página.");
      } catch {
        return falha(503, "INTERNO", "Não consegui guardar a situação do pagamento.");
      }
      return Response.json({ status });
    }
    if (valor === null) return falha(409, "CONFLITO", "O valor informado pela Z.PAY não confere com o checkout.");
    // Mesmo caminho do webhook; se ele chegar depois, promover acha o pagamento e não aplica duas vezes.
    const resultado = diario.promover([id], `consulta.checkout.paid:${id}`, valor);
    if (resultado !== "promovido") return falha(409, "CONFLITO", "Esse checkout mudou. Recarregue a página.");
    try {
      await diario.garantirGravado();
      diario.confirmarPromocao();
    } catch {
      diario.reverterPromocao();
      return falha(503, "INTERNO", "Não consegui guardar a confirmação do pagamento.");
    }
    return Response.json({ status: "paid" });
  }));
}
