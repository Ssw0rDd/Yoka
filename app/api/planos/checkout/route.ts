import { freioBloqueio } from "@/lib/api/bloqueio";
import { freioManutencao } from "@/lib/api/manutencao";
import { auth } from "@/auth";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoPainel, operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { corpoComTeto, falha, invalido, muitos, semSessao } from "@/lib/api/http";
import { permitir } from "@/lib/limite";
import { abrirCheckout, chaveDoDia, planoPago } from "@/lib/planos/zpay";

// Abre ou reaproveita o checkout da ZPay para um plano pago e devolve a URL de pagamento.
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
  // Checkout aberto com o mesmo valor é reaproveitado, para dois cliques não gerarem duas cobranças.
  const aberto = diario.checkoutAberto(userId, plano.id);
  if (aberto && aberto.valorCentavos === valor && idDeCheckout(aberto.id) && !urlDeCheckout(aberto.url)) {
    return falha(409, "CONFLITO", "Esse checkout antigo não tem link salvo. Verifique o pagamento ou aguarde o link expirar.");
  }
  if (aberto && aberto.valorCentavos === valor && idDeCheckout(aberto.id) && urlDeCheckout(aberto.url)) {
    return operacaoDoPainel(() => operacaoDoUsuario(userId, async () => {
      if ((await auth())?.user?.id !== userId) return semSessao();
      const freioAtual = await freioBloqueio(userId);
      if (freioAtual) return freioAtual;
      const manutencaoAtual = await freioManutencao(userId);
      if (manutencaoAtual) return manutencaoAtual;
      const atual = diario.checkoutAberto(userId, plano.id);
      if (!atual || atual.valorCentavos !== valor || !idDeCheckout(atual.id) || !urlDeCheckout(atual.url)) {
        return falha(409, "CONFLITO", "O pagamento mudou. Tente de novo.");
      }
      try {
        await diario.garantirGravado();
      } catch {
        return falha(503, "INTERNO", "Não consegui guardar o pagamento.");
      }
      return Response.json({ url: atual.url });
    }));
  }
  // Chave de idempotência por janela de 30 minutos (ver chaveDoDia).
  const chave = chaveDoDia(userId, plano.id, Date.now(), diario.jaPediu(userId, plano.id));
  let criado: Awaited<ReturnType<typeof abrirCheckout>>;
  try {
    criado = await abrirCheckout(plano, chave, nome, valor);
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : "";
    // Só repassa mensagens nossas; erro cru do provedor não vai para a tela.
    const segura =
      mensagem.startsWith("A ZPay") || mensagem.startsWith("Pagamento ainda")
        ? mensagem
        : "Não consegui abrir o pagamento.";
    return falha(503, "MODELO_INDISPONIVEL", segura);
  }
  return operacaoDoPainel(() => operacaoDoUsuario(userId, async () => {
    if ((await auth())?.user?.id !== userId) return semSessao();
    const freioAtual = await freioBloqueio(userId);
    if (freioAtual) return freioAtual;
    const manutencaoAtual = await freioManutencao(userId);
    if (manutencaoAtual) return manutencaoAtual;
    // O pagamento pode ter sido confirmado enquanto a ZPay respondia.
    if (diario.checkoutJaPago(criado.id, chave)) {
      return falha(409, "CONFLITO", "Esse pagamento já foi confirmado. Atualize a página.");
    }
    try {
      await diario.guardarCheckoutConfirmado({
        id: criado.id,
        url: criado.url,
        chave,
        userId,
        plano: plano.id,
        valorCentavos: valor,
        criadoEm: new Date().toISOString(),
      });
    } catch {
      return falha(503, "INTERNO", "Não consegui guardar o pagamento.");
    }
    return Response.json({ url: criado.url });
  }));
}

function idDeCheckout(id: string) {
  return /^[A-Za-z0-9_-]{1,80}$/.test(id);
}

// Só aceita link de pagamento do domínio da ZPay, sem credenciais na URL.
function urlDeCheckout(url: unknown): url is string {
  if (typeof url !== "string") return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && parsed.hostname === "zpaysolution.com" && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}
