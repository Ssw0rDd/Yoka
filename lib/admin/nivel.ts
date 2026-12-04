// Nível de anúncio e recado da equipe. Urgente pede "Entendi"; os outros só "Dispensar".
export const NIVEIS = ["info", "aviso", "urgente"] as const;
export type Nivel = (typeof NIVEIS)[number];

export function nivelDe(bruto: unknown): Nivel {
  return bruto === "aviso" || bruto === "urgente" ? bruto : "info";
}

// Tira tags, junta espaços e corta em 140; menos de 4 letras volta "" e a rota recusa.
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
