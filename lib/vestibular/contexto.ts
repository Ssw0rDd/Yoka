import type { VestibularChat } from "@/lib/diario/diario";
import type { DataVestibular } from "@/lib/diario/preparo";
import { linhaDeIncidencia, type Incidencia } from "@/lib/livraria/referencias";
import { MATERIAS, exameDe, temasDe } from "./catalogo";
import { dataDoPreparo, diasAte, rotuloDias } from "./dias";

function dataBr(dia: string): string {
  const [a, m, d] = dia.split("-");
  return `${d}/${m}/${a}`;
}

export function textoDoVestibular(vestibular: VestibularChat, ajustes: Record<string, DataVestibular>, agora = Date.now(), incidencia: Incidencia | null = null): string {
  const exame = exameDe(vestibular.exame);
  const materia = MATERIAS[vestibular.materia];
  if (!exame || !materia) return "";
  const nome = exame.id === "outro" ? vestibular.nomeLivre ?? "Concurso" : `${exame.sigla} (${exame.nome})`;
  const data = dataDoPreparo(vestibular, ajustes);
  const dias = data ? diasAte(data.data, agora) : null;
  const quando = data
    ? `${rotuloDias(dias)} (${dataBr(data.data)}${data.situacao === "prevista" ? ", data prevista" : ""}${data.fase ? `, ${data.fase}` : ""})`
    : "sem data marcada";
  const temas = temasDe(exame, vestibular.materia);
  const altos = temas.filter((tema) => tema.incidencia === "alta").map((tema) => tema.nome);
  const medios = temas.filter((tema) => tema.incidencia === "media").map((tema) => tema.nome);
  const formato = exame.formato.questoes
    ? `${exame.formato.questoes} questões, ${exame.formato.alternativas} alternativas, ${exame.formato.duracao}`
    : `${exame.formato.alternativas} alternativas`;
  return [
    `Prova: ${nome}${exame.banca ? `, banca ${exame.banca}` : ""}. ${quando}.`,
    `Matéria deste chat: ${materia.nome}.`,
    `Formato: ${formato}.`,
    `Estilo da banca: ${exame.estilo}`,
    linhaDeIncidencia(incidencia, vestibular.materia),
    `O que mais cai em ${materia.nome} nesta prova: ${altos.join("; ")}.`,
    medios.length ? `Também costuma cair: ${medios.join("; ")}.` : "",
  ].filter(Boolean).join("\n");
}
