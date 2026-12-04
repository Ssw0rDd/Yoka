import { createHmac, timingSafeEqual } from "node:crypto";
import { planoPorId, type IdPlano, type Plano } from "./planos";

// Integração com a Z.PAY: abre e consulta checkout, confere a assinatura do webhook e lê o evento pago.
// A Z.PAY fala em reais; aqui dentro tudo é centavo inteiro.
// Carimbo do webhook mais velho (ou mais adiantado) que isso é recusado, contra reenvio de evento capturado.
const FOLGA_SEGUNDOS = 5 * 60;

export function reaisDe(centavos: number): number {
  return Math.round(centavos) / 100;
}

export function centavosDe(reais: unknown): number | null {
  const valor = typeof reais === "number" ? reais : Number(reais);
  if (!Number.isFinite(valor) || valor <= 0) return null;
  return Math.round(valor * 100);
}

export function assinaturaConfere(segredo: string, carimbo: string, corpo: string, assinatura: string): boolean {
  const segundos = Number(carimbo);
  // O HMAC roda sempre, mesmo sem segredo ou com carimbo vencido; as recusas só saem no fim.
  const esperado = createHmac("sha256", segredo || "vazio").update(`${carimbo}.${corpo}`).digest("hex");
  const recebido = assinatura.trim().toLowerCase();
  const a = Buffer.from(esperado);
  const b = Buffer.from(recebido);
  const mesmo = a.length === b.length && timingSafeEqual(a, b);
  const agora = Math.floor(Date.now() / 1000);
  if (!segredo || !Number.isFinite(segundos) || Math.abs(agora - segundos) > FOLGA_SEGUNDOS) return false;
  return mesmo;
}

export type EventoPago = {
  eventoId: string;
  // Todo identificador que o evento trouxe; o diário procura o checkout por qualquer um deles.
  pistas: string[];
  valorCentavos: number;
};

// Só interessa pagamento confirmado; outro evento ou status devolve null e o webhook responde ok sem fazer nada.
export function lerEventoPago(corpo: string): EventoPago | null {
  let json: { event?: unknown; data?: Record<string, unknown> };
  try {
    json = JSON.parse(corpo) as { event?: unknown; data?: Record<string, unknown> };
  } catch {
    return null;
  }
  const evento = typeof json.event === "string" ? json.event : "";
  if (evento !== "checkout.paid" && evento !== "payment.paid") return null;
  const data = json.data ?? {};
  if (data.status !== "paid") return null;
  const id = typeof data.id === "string" ? data.id : "";
  if (!id) return null;
  const valor = centavosDe(data.amount);
  if (valor === null) return null;
  // O ID do checkout pode vir em data.checkout.id ou em data.checkoutId, conforme o evento.
  const checkout = data.checkout;
  const checkoutId =
    checkout && typeof checkout === "object" && typeof (checkout as { id?: unknown }).id === "string"
      ? (checkout as { id: string }).id
      : "";
  const chave = typeof data.idempotencyKey === "string" ? data.idempotencyKey : "";
  const extra = typeof data.checkoutId === "string" ? data.checkoutId : "";
  return { eventoId: `${evento}:${id}`, pistas: [checkoutId, extra, chave, id].filter(Boolean), valorCentavos: valor };
}

// Chave de idempotência: na mesma janela de 30 minutos, clique repetido cai no mesmo checkout da Z.PAY.
// Quem já pediu esse plano antes ganha chave única, para a recompra não reaproveitar um checkout velho.
export function chaveDoDia(userId: string, plano: IdPlano, agora = Date.now(), repetido = false): string {
  const janela = Math.floor(agora / (30 * 60_000));
  const base = `${userId}:${plano}:${janela}`;
  return repetido ? `${base}:${agora}` : base;
}

export async function abrirCheckout(plano: Plano, chave: string, nome: string, valorCentavos = plano.precoCentavos): Promise<{ id: string; url: string }> {
  const base = (process.env.ZPAY_BASE_URL || "https://zpaysolution.com/api/v1").replace(/\/$/, "");
  const clientId = process.env.ZPAY_CLIENT_ID;
  const clientSecret = process.env.ZPAY_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Pagamento ainda não está configurado.");
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), 15_000);
  try {
    const resposta = await fetch(`${base}/checkouts`, {
      method: "POST",
      signal: controle.signal,
      headers: {
        "content-type": "application/json",
        "client-id": clientId,
        "client-secret": clientSecret,
        ...(base.includes("/sandbox") ? { "X-ZPay-Sandbox": "1" } : {}),
      },
      body: JSON.stringify({
        amount: reaisDe(valorCentavos),
        name: `Yoka ${plano.nome}`,
        description: `Yoka ${plano.nome}`,
        payerName: nome.slice(0, 80),
        idempotencyKey: chave,
      }),
    });
    const json = (await resposta.json().catch(() => null)) as Record<string, unknown> | null;
    if (!resposta.ok || !json) throw new Error("A ZPay não abriu o pagamento.");
    // A resposta não tem forma fixa: o ID aparece na raiz ou dentro de data.
    const id = texto(json.checkoutId) || texto(json.id) || texto(aninhado(json.data, "checkoutId")) || texto(aninhado(json.data, "id"));
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) throw new Error("A ZPay não devolveu o checkout.");
    const url = texto(json.checkoutUrl) || texto(json.url);
    // A pessoa é mandada para essa URL; só aceita o domínio da Z.PAY.
    if (!url.startsWith("https://zpaysolution.com/")) throw new Error("A ZPay devolveu um endereço inesperado.");
    return { id, url };
  } finally {
    clearTimeout(timer);
  }
}

// Consulta direta para conciliar quando o webhook atrasa ou não chega. Lê no máximo 16 KB da resposta.
export async function consultarCheckout(id: string): Promise<{ status: "paid" | "pending" | "expired" | "failed"; valorCentavos: number | null }> {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) throw new Error("Checkout inválido.");
  const clientId = process.env.ZPAY_CLIENT_ID;
  const clientSecret = process.env.ZPAY_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Pagamento ainda não está configurado.");
  const base = (process.env.ZPAY_BASE_URL || "https://zpaysolution.com/api/v1").replace(/\/$/, "");
  const resposta = await fetch(`${base}/checkouts/${id}`, {
    method: "GET",
    redirect: "error",
    signal: AbortSignal.timeout(8_000),
    headers: {
      "client-id": clientId,
      "client-secret": clientSecret,
      ...(base.includes("/sandbox") ? { "X-ZPay-Sandbox": "1" } : {}),
    },
  });
  if (!resposta.ok) throw new Error("A ZPay não consultou o pagamento.");
  const leitor = resposta.body?.getReader();
  if (!leitor) throw new Error("A ZPay devolveu uma resposta vazia.");
  const partes: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await leitor.read();
      if (done) break;
      total += value.byteLength;
      if (total > 16_384) {
        await leitor.cancel().catch(() => {});
        throw new Error("A ZPay devolveu uma resposta grande demais.");
      }
      partes.push(value);
    }
  } finally {
    leitor.releaseLock();
  }
  const bruto = Buffer.concat(partes).toString("utf8");
  let json: Record<string, unknown> | null;
  try { json = JSON.parse(bruto) as Record<string, unknown>; } catch { json = null; }
  const status = json?.status;
  if (status !== "paid" && status !== "pending" && status !== "expired" && status !== "failed") {
    throw new Error("A ZPay devolveu um status inesperado.");
  }
  const valorCentavos = centavosDe(json?.amount);
  if (status === "paid" && valorCentavos === null) throw new Error("A ZPay devolveu um valor inesperado.");
  return { status, valorCentavos };
}

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor : "";
}

function aninhado(valor: unknown, campo: string): unknown {
  return valor && typeof valor === "object" ? (valor as Record<string, unknown>)[campo] : "";
}

// Plano que pode ir para o checkout. O piso de R$ 2 tira o Livre; ID desconhecido também volta null.
export function planoPago(id: string): Plano | null {
  const plano = planoPorId(id);
  if (plano.id !== id || plano.precoCentavos < 200) return null;
  return plano;
}
