export type OfensivaCurta = { dia: string; atual: number; hojeConta: boolean };

const DIA_MS = 86_400_000;

export function diaAntes(dia: string, n = 1): string {
  return new Date(Date.parse(`${dia}T00:00:00Z`) - n * DIA_MS).toISOString().slice(0, 10);
}

export function ofensivaNoDia(o: OfensivaCurta, hoje: string): OfensivaCurta {
  if (hoje <= o.dia) return o;
  const continua = diaAntes(hoje) === o.dia && o.hojeConta;
  return { dia: hoje, atual: continua ? o.atual : 0, hojeConta: false };
}

export function ofensivaComHoje(o: OfensivaCurta, hoje: string): OfensivaCurta {
  const base = ofensivaNoDia(o, hoje);
  return base.hojeConta ? base : { dia: base.dia, atual: base.atual + 1, hojeConta: true };
}

export function ofensivaMaisNova(a: OfensivaCurta, b: OfensivaCurta): OfensivaCurta {
  if (a.dia !== b.dia) return a.dia > b.dia ? a : b;
  return { dia: a.dia, atual: Math.max(a.atual, b.atual), hojeConta: a.hojeConta || b.hojeConta };
}

export function rotuloDaOfensiva({ atual, hojeConta }: OfensivaCurta): string {
  return `Ofensiva de ${atual} ${atual === 1 ? "dia" : "dias"}, ${hojeConta ? "hoje já contou" : "hoje ainda não contou"}`;
}
