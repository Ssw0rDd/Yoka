// Modo manutenção ligado pelo painel. ate null deixa ligado até alguém desligar.
export type Manutencao = { ligada: boolean; texto: string; ate: string | null };

export function manutencaoVazia(): Manutencao {
  return { ligada: false, texto: "", ate: null };
}

export function limparManutencao(bruto: Partial<Manutencao> | undefined): Manutencao {
  if (!bruto) return manutencaoVazia();
  const texto = (bruto.texto ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, 140);
  const ate = typeof bruto.ate === "string" && Number.isFinite(Date.parse(bruto.ate)) ? bruto.ate : null;
  return { ligada: Boolean(bruto.ligada), texto, ate };
}

// Desliga sozinha quando o prazo passa, sem precisar regravar o estado.
export function manutencaoAtiva(estado: Manutencao, agora = Date.now()) {
  if (!estado.ligada) return false;
  if (!estado.ate) return true;
  return Date.parse(estado.ate) > agora;
}

export function avisoDaManutencao(estado: Manutencao) {
  return estado.texto || "O Yoka está em manutenção. Tente de novo em instantes.";
}
