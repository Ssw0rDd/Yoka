import { createHmac, timingSafeEqual } from "node:crypto";
import { planoPorId, type IdPlano, type Plano } from "./planos";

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
  pistas: string[];
  valorCentavos: number;
};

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
  const checkout = data.checkout;
  const checkoutId =
    checkout && typeof checkout === "object" && typeof (checkout as { id?: unknown }).id === "string"
      ? (checkout as { id: string }).id
      : "";
  const chave = typeof data.idempotencyKey === "string" ? data.idempotencyKey : "";
  const extra = typeof data.checkoutId === "string" ? data.checkoutId : "";
  return { eventoId: `${evento}:${id}`, pistas: [checkoutId, extra, chave, id].filter(Boolean), valorCentavos: valor };
}

export function chaveDoDia(userId: string, plano: IdPlano, agora = Date.now(), repetido = false): string {
  const janela = Math.floor(agora / (30 * 60_000));
  const base = `${userId}:${plano}:${janela}`;
  return repetido ? `${base}:${agora}` : base;
}

function acesso() {
  const base = (process.env.ZPAY_BASE_URL || "https://zpaysolution.com/api/v1").replace(/\/$/, "");
  const clientId = process.env.ZPAY_CLIENT_ID;
  const clientSecret = process.env.ZPAY_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Pagamento ainda não está configurado.");
  const cabecalhos: Record<string, string> = {
    "client-id": clientId,
    "client-secret": clientSecret,
    ...(base.includes("/sandbox") ? { "X-ZPay-Sandbox": "1" } : {}),
  };
  return { base, cabecalhos };
}

export type CobrancaPix = { id: string; copiaECola: string; qrCode: string };

function imagemDoQr(valor: unknown): string {
  const bruto = texto(valor).replace(/^data:image\/png;base64,/i, "").replace(/\s+/g, "");
  if (!bruto || bruto.length > 300_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(bruto)) return "";
  return `data:image/png;base64,${bruto}`;
}

export async function abrirPix(plano: Plano, chave: string, nome: string, valorCentavos = plano.precoCentavos): Promise<CobrancaPix> {
  const { base, cabecalhos } = acesso();
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), 15_000);
  try {
    const resposta = await fetch(`${base}/payments`, {
      method: "POST",
      redirect: "error",
      signal: controle.signal,
      headers: { "content-type": "application/json", ...cabecalhos },
      body: JSON.stringify({
        amount: reaisDe(valorCentavos),
        description: `Yoka ${plano.nome}`,
        payerName: nome.slice(0, 80),
        idempotencyKey: chave,
      }),
    });
    const json = (await resposta.json().catch(() => null)) as Record<string, unknown> | null;
    if (!resposta.ok || !json) throw new Error("A ZPay não gerou o Pix.");
    const dados = objeto(json.data);
    const pix = objeto(dados.pix);
    const campo = (nome: string) => texto(json[nome]) || texto(dados[nome]) || texto(pix[nome]);
    const id = campo("paymentId") || campo("id");
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) throw new Error("A ZPay não devolveu o Pix.");
    const copiaECola = campo("copyPaste").trim();
    if (!/^[\x20-\x7E]{20,1000}$/.test(copiaECola)) throw new Error("A ZPay não devolveu o código do Pix.");
    return { id, copiaECola, qrCode: imagemDoQr(campo("qrCodeBase64")) };
  } finally {
    clearTimeout(timer);
  }
}

export async function consultarCheckout(
  id: string,
  tipo: "pix" | "checkout" = "checkout",
): Promise<{ status: "paid" | "pending" | "expired" | "failed"; valorCentavos: number | null }> {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) throw new Error("Checkout inválido.");
  const { base, cabecalhos } = acesso();
  const resposta = await fetch(`${base}/${tipo === "pix" ? "payments" : "checkouts"}/${id}`, {
    method: "GET",
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
    headers: cabecalhos,
  });
  if (!resposta.ok) throw new Error(`A ZPay não consultou o pagamento (HTTP ${resposta.status}).`);
  const leitor = resposta.body?.getReader();
  if (!leitor) throw new Error("A ZPay devolveu uma resposta vazia.");
  const partes: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await leitor.read();
      if (done) break;
      total += value.byteLength;
      if (total > 262_144) {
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
  if (json && typeof json.status !== "string" && json.data && typeof json.data === "object") json = objeto(json.data);
  const status = typeof json?.status === "string" ? json.status.trim().toLowerCase() : json?.status;
  if (status !== "paid" && status !== "pending" && status !== "expired" && status !== "failed") {
    const nome = typeof status === "string" ? status.replace(/[^a-z_]/g, "").slice(0, 30) : typeof status;
    throw new Error(`A ZPay devolveu um status inesperado (${nome || "vazio"}).`);
  }
  const valorCentavos = centavosDe(json?.amount);
  if (status === "paid" && valorCentavos === null) throw new Error("A ZPay devolveu um valor inesperado.");
  return { status, valorCentavos };
}

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor : "";
}

function objeto(valor: unknown): Record<string, unknown> {
  return valor && typeof valor === "object" && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};
}

export function planoPago(id: string): Plano | null {
  const plano = planoPorId(id);
  if (plano.id !== id || plano.precoCentavos < 200) return null;
  return plano;
}
