import type { Chat } from "@/lib/diario/diario";
import type { ItemProva } from "@/lib/tutor/types";
import type { ItemGabarito } from "./corrigir";

// Monta o gabarito que acompanha o link público da prova. Primeiro tenta o gabarito do chat;
// sem ele, reaproveita a correção já feita. null quando não dá para garantir as respostas.
export function gabaritoParaCompartilhar(chat: Chat, provaId: string): ItemGabarito[] | null {
  const prova = chat.provas.find((item) => item.id === provaId);
  if (!prova) return null;
  const exam = chat.exam;
  // Dados antigos não vinculavam o gabarito por provaId. Só associar quando o
  // conteúdo completo identifica uma única prova; q1/q2 são reutilizados.
  const legadoUnico = exam?.provaId === undefined && exam?.items.length &&
    chat.provas.filter((item) => questoesIguais(exam.items, item.items)).length === 1 &&
    questoesIguais(exam.items, prova.items);
  if (exam?.items.length && (exam.provaId === provaId || legadoUnico) && idsIguais(exam.items, prova.items)) {
    return exam.items.map((item) => ({
      id: item.id,
      kind: item.kind ?? "multipla",
      stem: item.stem ?? "",
      choices: item.choices ?? [],
      answer: item.answer,
      why: item.why ?? "",
    }));
  }
  if (!prova.resultados?.length) return null;
  const porId = new Map(prova.resultados.map((item) => [item.id, item]));
  const itens: ItemGabarito[] = [];
  for (const item of prova.items) {
    const resultado = porId.get(item.id);
    if (!resultado?.answer) return null;
    itens.push({
      id: item.id,
      kind: item.kind,
      stem: item.stem,
      choices: item.choices,
      answer: resultado.answer,
      why: resultado.explanation ?? "",
    });
  }
  return itens;
}

function idsIguais(a: { id: string }[], b: { id: string }[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((item, indice) => item.id === b[indice]?.id);
}

function questoesIguais(a: ItemGabarito[], b: ItemProva[]): boolean {
  return a.length === b.length && a.every((item, indice) => {
    const outro = b[indice];
    const opcoes = item.choices ?? [];
    return outro !== undefined && item.id === outro.id && (item.kind ?? "multipla") === outro.kind && (item.stem ?? "") === outro.stem &&
      opcoes.length === outro.choices.length && opcoes.every((opcao, numero) =>
        opcao.key === outro.choices[numero]?.key && opcao.label === outro.choices[numero]?.label);
  });
}
