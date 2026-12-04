import type { IdPlano } from "@/lib/planos/planos";

// Quantos desafios por dia cada plano gera; o Tutor cai no último caso.
export function tetoDesafioDoDia(plano: IdPlano): number {
  if (plano === "livre") return 1;
  if (plano === "estudo") return 5;
  if (plano === "foco") return 10;
  return 20;
}
