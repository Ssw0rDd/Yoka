import type { Nivel } from "@/lib/admin/nivel";
import type { IdPlano } from "./planos";

// Formas gravadas no diário para pessoa, cota, checkout, pagamento, anúncio e auditoria.
export type OrigemPessoa = "conta" | "google";

export type Pessoa = {
  id: string;
  email: string;
  nome: string;
  origem: OrigemPessoa;
  // Plano contratado; o que vale de fato sai de planoVigente, que olha planoAte.
  plano: IdPlano;
  planoAte: string | null;
  bloqueada: boolean;
  motivoBloqueio: string | null;
  // null com bloqueada = true é pausa sem prazo.
  bloqueadaAte: string | null;
};

// dia é AAAA-MM-DD em São Paulo; a cota zera quando o dia muda.
export type CotaDia = { dia: string; usadas: number; desafios?: number };

// Sem situacao, o checkout ainda está aberto. chave é a de idempotência mandada à Z.PAY.
export type CheckoutPendente = {
  id: string;
  url?: string;
  chave: string;
  userId: string;
  plano: IdPlano;
  valorCentavos: number;
  criadoEm: string;
  situacao?: "expired" | "failed";
  encerradoEm?: string;
};

export type Pagamento = {
  id: string;
  checkoutId?: string;
  checkoutChave?: string;
  userId: string;
  plano: IdPlano;
  valorCentavos: number;
  em: string;
};

export type Anuncio = { id: string; texto: string; ate: string; nivel: Nivel };

export type Auditoria = { id: string; adminId: string; acao: string; alvo: string; em: string };

// Pessoa nova (ou lida do disco) começa no Livre, sem bloqueio; email e nome já saem cortados.
export function pessoaLivre(parcial: { id: string; email?: string; nome?: string; origem?: OrigemPessoa }): Pessoa {
  return {
    id: parcial.id,
    email: (parcial.email ?? "").slice(0, 80),
    nome: (parcial.nome ?? "Você").replace(/\s+/g, " ").trim().slice(0, 40) || "Você",
    origem: parcial.origem === "google" ? "google" : "conta",
    plano: "livre",
    planoAte: null,
    bloqueada: false,
    motivoBloqueio: null,
    bloqueadaAte: null,
  };
}

export function motivoLimpo(texto: string | undefined): string | null {
  const limpo = (texto ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, 180);
  return limpo || null;
}
