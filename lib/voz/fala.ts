import { limparExpressoes, semExpressoes } from "./expressao";

export const TETO_FALA = 600;

const MARCA = /(\[(?:\/?enfase|sussurro|animada|calma|curiosa|risinho)\])/i;
const TOM_NO_FIM = /(?:\s*\[(?:sussurro|animada|calma|curiosa|risinho)\]\s*)+$/i;
const TOM_OU_ENFASE = /\[\/?enfase\]|\[(?:sussurro|animada|calma|curiosa|risinho)\]\s*/gi;

export function falaComTeto(texto: string, teto = TETO_FALA): string {
  const limpo = limparExpressoes(texto);
  if (semExpressoes(limpo).length <= teto) return limpo;
  let saida = "";
  for (const pedaco of limpo.split(MARCA)) {
    if (!pedaco) continue;
    if (MARCA.test(pedaco)) {
      saida += pedaco;
      continue;
    }
    if (semExpressoes(saida + pedaco).length <= teto) {
      saida += pedaco;
      continue;
    }
    let corte = Math.max(0, teto - semExpressoes(saida).length);
    while (corte > 0 && semExpressoes(saida + pedaco.slice(0, corte)).length > teto) corte -= 1;
    const espaco = pedaco.lastIndexOf(" ", corte);
    if (corte < pedaco.length && /\S/.test(pedaco[corte] ?? "") && espaco > 0) corte = espaco;
    saida += pedaco.slice(0, corte);
    break;
  }
  return limparExpressoes(saida).replace(TOM_NO_FIM, "").trim();
}

export function semMarcasDeExpressao(texto: string): string {
  return texto.replace(TOM_OU_ENFASE, "");
}
