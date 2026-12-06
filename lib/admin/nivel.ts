export const NIVEIS = ["info", "aviso", "urgente"] as const;
export type Nivel = (typeof NIVEIS)[number];

export function nivelDe(bruto: unknown): Nivel {
  return bruto === "aviso" || bruto === "urgente" ? bruto : "info";
}

export function textoDoAnuncio(bruto: unknown) {
  const limpo = String(bruto ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, 140);
  if (limpo.length < 4) return "";
  return limpo;
}

export function rotuloDoNivel(nivel: Nivel) {
  if (nivel === "urgente") return "Urgente";
  if (nivel === "aviso") return "Aviso";
  return "Info";
}

export function precisaEntender(nivel: Nivel) {
  return nivel === "urgente";
}

export function rotuloDispensa(nivel: Nivel) {
  return precisaEntender(nivel) ? "Entendi" : "Dispensar";
}
