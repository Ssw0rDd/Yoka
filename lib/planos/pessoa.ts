import type { Nivel } from "@/lib/admin/nivel";
import type { IdPlano } from "./planos";

export type OrigemPessoa = "conta" | "google";

export type Pessoa = {
  id: string;
  email: string;
  nome: string;
  origem: OrigemPessoa;
  plano: IdPlano;
  planoAte: string | null;
  bloqueada: boolean;
  motivoBloqueio: string | null;
  bloqueadaAte: string | null;
};

export type CotaDia = { dia: string; usadas: number; desafios?: number };

export type CheckoutPendente = {
  id: string;
  url?: string;
  pix?: { copiaECola: string; qrCode: string };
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
