export function rotuloAssinar(ocupado: boolean, planoAtual: boolean, gratuito: boolean, nome: string): string | null {
  if (planoAtual) return null;
  if (gratuito) return null;
  return ocupado ? "Abrindo…" : `Quero o ${nome}`;
}

export function avisoDaConciliacao(status: string | undefined): { tipo: "pago" | "aberto" | "expirado" | "falhou"; texto: string } | null {
  if (status === "paid") return { tipo: "pago", texto: "Pagamento confirmado." };
  if (status === "pending") return { tipo: "aberto", texto: "Pagamento ainda aberto na Z.PAY." };
  if (status === "expired") return { tipo: "expirado", texto: "Esse pagamento expirou." };
  if (status === "failed") return { tipo: "falhou", texto: "Esse pagamento falhou." };
  return null;
}
