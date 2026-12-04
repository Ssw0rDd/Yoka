import type { Cartao } from "@/lib/tutor/types";

const DIA = 86_400_000;

// Caixa de Leitner: cada acerto empurra o cartão para uma caixa que volta mais tarde.
// Errar devolve para a caixa 1, que volta na hora.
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

// O que venceu antes vem primeiro. O cartão que acabou de ser errado vence "agora", então
// vai para o fim da fila da sessão em vez de voltar na mesma hora.
export function paraRevisar(cartoes: Cartao[], agora: number): Cartao[] {
  return cartoes
    .filter((cartao) => Date.parse(cartao.proxima) <= agora + 60_000)
    .sort((a, b) => Date.parse(a.proxima) - Date.parse(b.proxima) || a.caixa - b.caixa);
}

// Chave para achar cartão repetido: sem acento, sem pontuação, minúsculas.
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
  // O que passar do teto do chat é descartado em silêncio.
  return saida.slice(0, Math.max(0, LIMITE_CARTOES - existentes.length));
}
