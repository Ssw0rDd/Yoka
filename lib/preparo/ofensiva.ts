import { DIA_RE, LIMITES, type Preparo } from "@/lib/diario/preparo";
import { diaAntes, type OfensivaCurta } from "./ofensiva-curta";

export function comDiaMarcado(preparo: Preparo, userId: string, dia: string): Preparo {
  if (!DIA_RE.test(dia)) return preparo;
  const atuais = preparo.dias[userId] ?? [];
  if (atuais.includes(dia)) return preparo;
  const dias = [dia, ...atuais].sort().reverse().slice(0, LIMITES.dias);
  return { ...preparo, dias: { ...preparo.dias, [userId]: dias } };
}

export type Ofensiva = { atual: number; recorde: number; hojeConta: boolean; semana: { dia: string; estudou: boolean }[] };

export function ofensivaDe(dias: string[], hoje: string): Ofensiva {
  const marcados = new Set(dias);
  const hojeConta = marcados.has(hoje);
  let cursor = hojeConta ? hoje : diaAntes(hoje);
  let atual = 0;
  while (marcados.has(cursor)) {
    atual += 1;
    cursor = diaAntes(cursor);
  }
  let recorde = 0;
  let corrida = 0;
  let anterior = "";
  for (const dia of [...marcados].sort()) {
    corrida = anterior && diaAntes(dia) === anterior ? corrida + 1 : 1;
    recorde = Math.max(recorde, corrida);
    anterior = dia;
  }
  const semana = Array.from({ length: 7 }, (_, i) => {
    const dia = diaAntes(hoje, 6 - i);
    return { dia, estudou: marcados.has(dia) };
  });
  return { atual, recorde: Math.max(recorde, atual), hojeConta, semana };
}

export function ofensivaCurta(dias: string[], hoje: string): OfensivaCurta {
  const { atual, hojeConta } = ofensivaDe(dias, hoje);
  return { dia: hoje, atual, hojeConta };
}
