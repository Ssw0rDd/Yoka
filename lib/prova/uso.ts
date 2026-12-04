// O que a folha da prova mostra. "mim": a pessoa responde; "aplicar": ela aplica numa turma.
// publica é a folha aberta pelo link, onde quem responde é sempre o aluno.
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
