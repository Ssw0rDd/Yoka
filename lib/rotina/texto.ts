// Texto da rotina em uma linha só, até 400 caracteres.
export function limparTextoRotina(bruto: unknown): string {
  if (typeof bruto !== "string") return "";
  return bruto.replace(/\s+/g, " ").trim().slice(0, 400);
}
