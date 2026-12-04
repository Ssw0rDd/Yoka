import { limparExpressoes, semExpressoes } from "./expressao";

// Teto de uma leitura na voz: conta o que se ouve, não as marcas de expressão.
export const TETO_FALA = 600;

const MARCA = /(\[(?:\/?enfase|sussurro|animada|calma|curiosa|risinho)\])/i;
const TOM_NO_FIM = /(?:\s*\[(?:sussurro|animada|calma|curiosa|risinho)\]\s*)+$/i;
const TOM_OU_ENFASE = /\[\/?enfase\]|\[(?:sussurro|animada|calma|curiosa|risinho)\]\s*/gi;

// Teto da fala que vai para a voz: conta só o que se ouve (as marcas de expressão não contam)
// e nunca parte uma marca ao meio. Ênfase que ficou aberta no corte vira texto comum.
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
    // Sem partir palavra, quando dá.
    const espaco = pedaco.lastIndexOf(" ", corte);
    if (corte < pedaco.length && /\S/.test(pedaco[corte] ?? "") && espaco > 0) corte = espaco;
    saida += pedaco.slice(0, corte);
    break;
  }
  return limparExpressoes(saida).replace(TOM_NO_FIM, "").trim();
}

// A aula escrita não leva marca de expressão: elas só existem na fala. Tira só as marcas
// conhecidas, sem mexer em colchete de Markdown, cor ou outra notação da aula.
export function semMarcasDeExpressao(texto: string): string {
  return texto.replace(TOM_OU_ENFASE, "");
}
