// Detector independente do microfone: recebe o nível RMS e o relógio do navegador.
// silencioMs: quanto silêncio encerra a vez da pessoa. Na conversa em tempo real é curto,
// porque se ela voltar a falar enquanto a Yoka pensa, a resposta é cancelada e as falas se juntam.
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
    // A pessoa está no meio de uma fala agora (já confirmada e ainda sem pausa).
    falandoAgora: () => falou && quietoDesde === null,
  };
}
