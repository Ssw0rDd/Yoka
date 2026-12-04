export function rotuloAssinar(ocupado: boolean, planoAtual: boolean, gratuito: boolean): string | null {
  if (planoAtual) return null;
  if (gratuito) return null;
  return ocupado ? "Abrindo…" : "Comprar 30 dias";
}

// status vem cru da Z.PAY (paid, pending, expired, failed); qualquer outro valor não mostra aviso.
export function avisoDaConciliacao(status: string | undefined): { tipo: "pago" | "aberto" | "expirado" | "falhou"; texto: string } | null {
  if (status === "paid") return { tipo: "pago", texto: "Pagamento confirmado." };
  if (status === "pending") return { tipo: "aberto", texto: "Pagamento ainda aberto na Z.PAY." };
  if (status === "expired") return { tipo: "expirado", texto: "Esse pagamento expirou." };
  if (status === "failed") return { tipo: "falhou", texto: "Esse pagamento falhou." };
  return null;
}
