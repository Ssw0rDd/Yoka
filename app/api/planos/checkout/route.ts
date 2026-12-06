import { freioBloqueio } from "@/lib/api/bloqueio";
import { freioManutencao } from "@/lib/api/manutencao";
import { auth } from "@/auth";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoPainel, operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { corpoComTeto, falha, invalido, muitos, naoEncontrado, semSessao } from "@/lib/api/http";
import { permitir } from "@/lib/limite";
import type { CheckoutPendente } from "@/lib/planos/pessoa";
import { abrirPix, chaveDoDia, planoPago } from "@/lib/planos/zpay";

function respostaPix(checkout: CheckoutPendente & { pix: NonNullable<CheckoutPendente["pix"]> }) {
  return Response.json({
    id: checkout.id,
    plano: checkout.plano,
    valorCentavos: checkout.valorCentavos,
    criadoEm: checkout.criadoEm,
    copiaECola: checkout.pix.copiaECola,
    qrCode: checkout.pix.qrCode,
  });
}

function temPix(checkout: CheckoutPendente | null): checkout is CheckoutPendente & { pix: NonNullable<CheckoutPendente["pix"]> } {
  return Boolean(checkout?.pix?.copiaECola) && idDeCheckout(checkout?.id ?? "");
}

export async function POST(req: Request) {
  const sessao = await auth();
  const userId = sessao?.user?.id;
  if (!userId) return semSessao();
  const freio = await freioBloqueio(userId);
  if (freio) return freio;
  const manutencao = await freioManutencao(userId);
  if (manutencao) return manutencao;
  if (!permitir(`checkout-${userId}`, 5)) return muitos("Muitos pagamentos seguidos. Espere um minuto.");
  const limitado = await corpoComTeto(req, 2_048);
  if (!limitado) return falha(413, "PEDIDO_INVALIDO", "Pedido grande demais.");
  const corpo = (await limitado.json().catch(() => null)) as { plano?: unknown } | null;
  const plano = planoPago(typeof corpo?.plano === "string" ? corpo.plano : "");
  if (!plano) return invalido("Escolha Estudo, Foco ou Tutor.");
  const diario = await diarioAtual();
  const nome = diario.pessoaExistente(userId)?.nome || sessao.user?.name || "Você";
  const valor = diario.precoCobrado(plano.id);
  if (valor < 200) return invalido("Esse desconto deixa o plano abaixo de R$ 2.");
  const aberto = diario.checkoutAberto(userId, plano.id);
  if (temPix(aberto) && aberto.valorCentavos === valor) {
    return operacaoDoPainel(() => operacaoDoUsuario(userId, async () => {
      if ((await auth())?.user?.id !== userId) return semSessao();
      const freioAtual = await freioBloqueio(userId);
      if (freioAtual) return freioAtual;
      const manutencaoAtual = await freioManutencao(userId);
      if (manutencaoAtual) return manutencaoAtual;
      const atual = diario.checkoutAberto(userId, plano.id);
      if (!temPix(atual) || atual.valorCentavos !== valor) {
        return falha(409, "CONFLITO", "O pagamento mudou. Tente de novo.");
      }
      try {
        await diario.garantirGravado();
      } catch {
        return falha(503, "INTERNO", "Não consegui guardar o pagamento.");
      }
      return respostaPix(atual);
    }));
  }
  const chave = chaveDoDia(userId, plano.id, Date.now(), diario.jaPediu(userId, plano.id));
  let criado: Awaited<ReturnType<typeof abrirPix>>;
  try {
    criado = await abrirPix(plano, chave, nome, valor);
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : "";
    const segura =
      mensagem.startsWith("A ZPay") || mensagem.startsWith("Pagamento ainda")
        ? mensagem
        : "Não consegui gerar o Pix.";
    return falha(503, "MODELO_INDISPONIVEL", segura);
  }
  return operacaoDoPainel(() => operacaoDoUsuario(userId, async () => {
    if ((await auth())?.user?.id !== userId) return semSessao();
    const freioAtual = await freioBloqueio(userId);
    if (freioAtual) return freioAtual;
    const manutencaoAtual = await freioManutencao(userId);
    if (manutencaoAtual) return manutencaoAtual;
    if (diario.checkoutJaPago(criado.id, chave)) {
      return falha(409, "CONFLITO", "Esse pagamento já foi confirmado. Atualize a página.");
    }
    const checkout = {
      id: criado.id,
      pix: { copiaECola: criado.copiaECola, qrCode: criado.qrCode },
      chave,
      userId,
      plano: plano.id,
      valorCentavos: valor,
      criadoEm: new Date().toISOString(),
    };
    try {
      await diario.guardarCheckoutConfirmado(checkout);
    } catch {
      return falha(503, "INTERNO", "Não consegui guardar o pagamento.");
    }
    return respostaPix(checkout);
  }));
}

export async function GET(req: Request) {
  const sessao = await auth();
  const userId = sessao?.user?.id;
  if (!userId) return semSessao();
  const freio = await freioBloqueio(userId);
  if (freio) return freio;
  if (!permitir(`situacao-pix-${userId}`, 40)) return muitos("Espere um pouco antes de conferir de novo.");
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!idDeCheckout(id)) return invalido("Pagamento inválido.");
  return operacaoDoUsuario(userId, async () => {
    if ((await auth())?.user?.id !== userId) return semSessao();
    const diario = await diarioAtual();
    if (diario.checkoutPagoDoUsuario(id, userId)) return Response.json({ status: "paid" });
    const checkout = diario.checkoutDe(id);
    if (!checkout || checkout.userId !== userId) return naoEncontrado("Pagamento");
    return Response.json({ status: checkout.situacao ?? "pending" });
  });
}

function idDeCheckout(id: string) {
  return /^[A-Za-z0-9_-]{1,80}$/.test(id);
}
