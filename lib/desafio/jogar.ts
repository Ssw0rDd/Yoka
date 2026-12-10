import type { GabaritoItem, Resposta, ResultadoQuestao } from "@/lib/tutor/types";
import type { DesafioPublico } from "./constantes";
import { itemPublico } from "./parser";

export { SEGUNDOS_DESAFIO, type DesafioPublico } from "./constantes";

export function montarDesafioPublico(id: string, gabarito: GabaritoItem[], criadoEm = new Date().toISOString()): DesafioPublico {
  return {
    id,
    createdAt: criadoEm,
    items: gabarito.map(itemPublico),
    respostas: null,
    resultados: null,
    score: null,
  };
}

export function corrigirDesafio(gabarito: GabaritoItem[], respostas: Resposta[]): {
  resultados: ResultadoQuestao[];
  score: number;
} {
  const porId = new Map(respostas.map((item) => [item.id, item]));
  const resultados = gabarito.map((item) => {
    const letra = (porId.get(item.id)?.key ?? "").trim().toUpperCase();
    const status = !letra ? "branco" as const : letra === item.answer.toUpperCase() ? "certa" as const : "errada" as const;
    return { id: item.id, status, answer: item.answer, explanation: item.why.slice(0, 800) };
  });
  const score = resultados.reduce((soma, item) => soma + (item.status === "certa" ? 1 : 0), 0);
  return { resultados, score };
}
