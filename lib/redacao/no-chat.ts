import type { MensagemChat } from "@/lib/diario/diario";
import type { Redacao } from "@/lib/diario/preparo";
import type { TurnoPublico } from "@/lib/tutor/types";

export const COMPETENCIAS = ["Norma culta", "Tema e repertório", "Argumentação", "Coesão", "Proposta de intervenção"] as const;

export function correcaoEmTexto(redacao: Redacao): string {
  const linhas = [
    `## Nota estimada: ${redacao.total} de 1000`,
    "",
    redacao.resumo,
    "",
    ...redacao.competencias.flatMap((competencia, i) => [`**C${i + 1} · ${COMPETENCIAS[i]}: ${competencia.nota}/200.** ${competencia.comentario}`, ""]),
    "_Nota estimada pela IA, não é a nota oficial. Quer reescrever um parágrafo? Mande aqui que eu olho com você._",
  ];
  return linhas.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function turnoDeTexto(texto: string): TurnoPublico {
  return {
    mode: "explicar", question: "", options: [], explanation: texto, speechText: "", sources: [], images: [],
    playground: null, figura: null, praise: "", critique: "", mindMap: [], exam: null, shownAnswers: [], error: "",
  };
}

export function mensagensDaRedacao(redacao: Redacao): [MensagemChat, MensagemChat] {
  const correcao = correcaoEmTexto(redacao);
  return [
    { id: crypto.randomUUID(), role: "aluno", text: `Redação para corrigir. Tema: ${redacao.tema}\n\n${redacao.texto}` },
    { id: crypto.randomUUID(), role: "tutor", text: correcao, turn: turnoDeTexto(correcao) },
  ];
}
