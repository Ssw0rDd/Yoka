import type { ItemProva, Resposta, ResultadoQuestao } from "@/lib/tutor/types";

export const SEGUNDOS_DESAFIO = 20;

export type DesafioPublico = {
  id: string;
  createdAt: string;
  items: ItemProva[];
  respostas: Resposta[] | null;
  resultados: ResultadoQuestao[] | null;
  score: number | null;
};
