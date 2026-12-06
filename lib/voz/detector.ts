export const SILENCIO_PADRAO_MS = 1600;
export const SILENCIO_TEMPO_REAL_MS = 900;

export function criarDetectorFala(inicio: number, falaConfirmada = false, silencioMs = SILENCIO_PADRAO_MS) {
  let falou = falaConfirmada;
  let vozDesde: number | null = null;
  let quietoDesde: number | null = null;
  return {
    observar(nivel: number, agora: number): boolean {
      if (nivel > 0.055) {
        vozDesde ??= agora;
        if (agora - vozDesde >= 200) falou = true;
        quietoDesde = null;
      } else {
        vozDesde = null;
        if (falou) {
          quietoDesde ??= agora;
          if (agora - quietoDesde >= silencioMs) return true;
        }
      }
      return agora - inicio >= 60_000;
    },
    houveFala: () => falou,
    falandoAgora: () => falou && quietoDesde === null,
  };
}
