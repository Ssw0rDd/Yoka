export const MIN_CARACTERES = 300;
export const MAX_CARACTERES = 6000;

export function linhasEstimadas(texto: string): number {
  return texto.split("\n").reduce((soma, paragrafo) => soma + Math.max(1, Math.ceil(paragrafo.length / 70)), 0);
}
