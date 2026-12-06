export type UsoProva = "mim" | "aplicar";

export function mostraCorrecaoNaFolha(uso: UsoProva, publica: boolean, corrigida: boolean) {
  if (!corrigida) return false;
  if (publica) return true;
  return uso === "mim";
}

export function mostraEntregaNaFolha(uso: UsoProva, publica: boolean, corrigida: boolean) {
  if (corrigida) return false;
  if (publica) return true;
  return uso === "mim";
}

export function mostraTurmaNaFolha(uso: UsoProva, publica: boolean) {
  return !publica && uso === "aplicar";
}

export function mostraResponderNaFolha(uso: UsoProva, publica: boolean) {
  if (publica) return true;
  return uso === "mim";
}
