export function observarCorte(entrada: {
  inicio: number;
  agora: number;
  nivel: number;
  nivelDaIa?: number;
  altoDesde: number;
  sensivel: boolean;
  limiarEco?: number;
}): { cortar: boolean; altoDesde: number } {
  if (entrada.agora - entrada.inicio < 1800) return { cortar: false, altoDesde: 0 };
  const limite = entrada.sensivel ? 400 : 600;
  const nivelDaIa = Number.isFinite(entrada.nivelDaIa) ? Math.max(0, entrada.nivelDaIa ?? 0) : 0;
  const limiar = Math.max(Math.min(0.65, 0.3 + nivelDaIa * 0.5), entrada.limiarEco ?? 0);
  if (entrada.nivel > limiar) {
    const desde = entrada.altoDesde || entrada.agora;
    return { cortar: entrada.agora - desde > limite, altoDesde: desde };
  }
  return { cortar: false, altoDesde: 0 };
}

export function criarDetectorCorte(inicio: number) {
  const ganhos: number[] = [];
  const saidaRecente: number[] = [];
  let inicioSom: number | null = null;
  let amostrasAudiveis = 0;
  let ganhoEco = 0;
  let altoDesde = 0;
  return {
    observar(entrada: { agora: number; nivel: number; nivelDaIa: number; sensivel: boolean }) {
      const saida = Number.isFinite(entrada.nivelDaIa) ? Math.max(0, entrada.nivelDaIa) : 0;
      if (inicioSom === null) {
        amostrasAudiveis = saida > 0.08 ? amostrasAudiveis + 1 : 0;
        if (amostrasAudiveis >= 3) inicioSom = entrada.agora;
      }
      const inicioCalibracao = inicioSom ?? inicio;
      saidaRecente.push(saida);
      if (saidaRecente.length > 6) saidaRecente.shift();
      if (inicioSom !== null && entrada.agora - inicioSom < 1800 && saida > 0.08) {
        ganhos.push(Math.max(0, entrada.nivel) / saida);
      } else if (!ganhoEco && ganhos.length >= 3) {
        const ordenados = [...ganhos].sort((a, b) => a - b);
        ganhoEco = ordenados[Math.floor(ordenados.length / 2)] ?? 0;
      }
      const limiarEco = ganhoEco
        ? Math.min(0.9, Math.max(...saidaRecente) * ganhoEco * 1.1 + 0.04)
        : undefined;
      const resultado = observarCorte({ ...entrada, inicio: inicioCalibracao, altoDesde, limiarEco });
      altoDesde = resultado.altoDesde;
      return resultado;
    },
  };
}

export function corteManual(agora: number) {
  return { desde: agora - 1200, preparada: true as const, falaConfirmada: false as const };
}

export function corteSobrevive(cortou: boolean, parou: boolean): boolean {
  return cortou && !parou;
}
