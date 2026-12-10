import { inicioDoDiaEmSaoPaulo } from "@/lib/planos/planos";
import type { Cartao } from "@/lib/tutor/types";

const DIA = 86_400_000;

export const INTERVALO_DIAS: Record<number, number> = { 1: 0, 2: 1, 3: 3, 4: 7, 5: 16 };

export const LIMITE_CARTOES = 200;

export function responderCartao(
  cartao: Cartao,
  resultado: "acertei" | "errei",
  agora: number,
): Cartao {
  if (resultado === "errei") {
    return { ...cartao, caixa: 1, proxima: new Date(agora).toISOString() };
  }
  const caixa = Math.min(5, cartao.caixa + 1);
  return {
    ...cartao,
    caixa,
    proxima: new Date(agora + (INTERVALO_DIAS[caixa] ?? 16) * DIA).toISOString(),
  };
}

export function paraRevisar(cartoes: Cartao[], agora: number): Cartao[] {
  const limite = inicioDoDiaEmSaoPaulo(agora) + DIA;
  return cartoes
    .filter((cartao) => Date.parse(cartao.proxima) < limite)
    .sort((a, b) => Date.parse(a.proxima) - Date.parse(b.proxima) || a.caixa - b.caixa);
}

export function chave(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function novosCartoes(
  existentes: Cartao[],
  gerados: { frente: string; verso: string }[],
  agora: number,
  criarId: () => string = () => crypto.randomUUID(),
): Cartao[] {
  const vistos = new Set(existentes.map((cartao) => chave(cartao.frente)));
  const saida: Cartao[] = [];
  for (const item of gerados) {
    const frente = item.frente.trim().slice(0, 200);
    const verso = item.verso.trim().slice(0, 600);
    const k = chave(frente);
    if (!frente || !verso || !k || vistos.has(k)) continue;
    vistos.add(k);
    saida.push({ id: criarId(), frente, verso, caixa: 1, proxima: new Date(agora).toISOString() });
  }
  return saida.slice(0, Math.max(0, LIMITE_CARTOES - existentes.length));
}
