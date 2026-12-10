import { z } from "zod";
import type { QuestaoSimulado, TamanhoSimulado } from "@/lib/diario/preparo";
import { MATERIAS, ehMateria, type IdMateria } from "@/lib/vestibular/catalogo";

export type Vaga = { materia: IdMateria; estilo: string; tema?: string };

const ROTACAO: IdMateria[] = [
  "matematica", "portugues", "historia", "biologia", "fisica",
  "geografia", "quimica", "literatura", "matematica", "filosofia",
  "biologia", "historia", "ingles", "fisica", "sociologia",
  "quimica", "portugues", "geografia", "matematica", "biologia",
];

const ESTILOS: Record<IdMateria, string[]> = {
  matematica: ["ENEM", "FUVEST", "EsPCEx", "ENEM", "ITA", "UNICAMP"],
  fisica: ["ENEM", "EsPCEx", "UNICAMP", "ENEM", "AFA", "ITA"],
  quimica: ["ENEM", "FUVEST", "UNICAMP", "ENEM", "UNESP", "IME"],
  biologia: ["ENEM", "FUVEST", "UNESP", "ENEM", "UNICAMP", "UERJ"],
  historia: ["ENEM", "FUVEST", "UNICAMP", "ENEM", "UERJ", "EsPCEx"],
  geografia: ["ENEM", "UNESP", "FUVEST", "ENEM", "EsPCEx", "UERJ"],
  portugues: ["ENEM", "FUVEST", "ENEM", "EsPCEx", "UNICAMP", "AFA"],
  literatura: ["FUVEST", "ENEM", "UNICAMP", "ENEM", "UNESP", "FUVEST"],
  filosofia: ["ENEM", "UNICAMP", "ENEM", "UERJ", "ENEM", "UNESP"],
  sociologia: ["ENEM", "UNICAMP", "ENEM", "UERJ", "ENEM", "UNESP"],
  ingles: ["ENEM", "FUVEST", "EsPCEx", "ENEM", "AFA", "UNICAMP"],
  espanhol: ["ENEM"],
  artes: ["ENEM"],
  redacao: ["ENEM"],
};

export function numeroDoDia(dia: string): number {
  const ms = Date.parse(`${dia}T00:00:00Z`);
  return Number.isFinite(ms) ? Math.floor(ms / 86_400_000) : 0;
}

export function vagasDaProva(tamanho: TamanhoSimulado, dia: string): Vaga[] {
  const n = numeroDoDia(dia);
  const inicio = (n * 7 + tamanho) % ROTACAO.length;
  return Array.from({ length: tamanho }, (_, i) => {
    const materia = ROTACAO[(inicio + i) % ROTACAO.length]!;
    const estilos = ESTILOS[materia];
    return { materia, estilo: estilos[(n + i + tamanho) % estilos.length]! };
  });
}

export const itemSimuladoSchema = z.object({
  materia: z.string(),
  estilo: z.string().optional().default(""),
  tema: z.string().optional().default(""),
  stem: z.string(),
  choices: z.array(z.object({ key: z.string(), label: z.string() })),
  answer: z.string(),
  why: z.string().optional().default(""),
});
export const blocoSimuladoSchema = z.object({ items: z.array(itemSimuladoSchema).min(1) });

const LETRAS = ["A", "B", "C", "D", "E"] as const;
const PROIBIDO = /<\s*(script|iframe|img|a|style)\b|https?:\/\/|todas as anteriores|nenhuma das anteriores/i;

export function chaveDoEnunciado(stem: string): string {
  return stem.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]+/g, " ").trim().slice(0, 120);
}

export function ordemDaQuestao(id: string, total: number): number[] {
  let semente = 0x811c9dc5;
  for (const caractere of id) semente = Math.imul(semente ^ caractere.charCodeAt(0), 0x01000193) >>> 0;
  const sortear = () => {
    semente = (semente + 0x6d2b79f5) >>> 0;
    let t = semente;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const ordem = Array.from({ length: total }, (_, i) => i);
  for (let i = total - 1; i > 0; i -= 1) {
    const j = Math.floor(sortear() * (i + 1));
    [ordem[i], ordem[j]] = [ordem[j]!, ordem[i]!];
  }
  return ordem;
}

export function trocarLetrasCitadas(texto: string, novaLetra: Map<string, string>): string {
  const trocar = (letra: string) => novaLetra.get(letra) ?? letra;
  return texto
    .replace(/\b([Aa]lternativas?|[Ll]etras?|[Oo]p[çc](?:ão|ões|ao|oes))(\s+)([A-E](?:\s*(?:,|e|ou)\s*[A-E])*)\b/g, (_tudo, palavra: string, espaco: string, letras: string) =>
      `${palavra}${espaco}${letras.replace(/[A-E]/g, trocar)}`)
    .replace(/(^|[.;:!?]\s+|\n\s*|\b(?:[Aa]lternativas?|[Ll]etras?|[Oo]p[çc](?:ão|ões|ao|oes))\s*)(\([A-E]\)(?:\s*(?:,|e|ou)\s*\([A-E]\))*)/g, (_tudo, antes: string, letras: string) =>
      `${antes}${letras.replace(/[A-E]/g, trocar)}`)
    .replace(/(^|[.;:!?]\s+|\n\s*)([A-E])\)/g, (_tudo, antes: string, letra: string) => `${antes}${trocar(letra)})`);
}

export function conferirQuestao(bruto: z.infer<typeof itemSimuladoSchema>, vaga: Vaga, id: string): QuestaoSimulado | null {
  const stem = bruto.stem.replace(/\r/g, "").trim();
  if (stem.length < 80 || stem.length > 900 || PROIBIDO.test(stem)) return null;
  const materia = ehMateria(bruto.materia) ? bruto.materia : vaga.materia;
  if (materia !== vaga.materia && MATERIAS[materia].area !== MATERIAS[vaga.materia].area) return null;
  const opcoes = bruto.choices.map((opcao) => ({ key: opcao.key.trim().toUpperCase(), label: opcao.label.replace(/\s+/g, " ").trim().slice(0, 300) }));
  if (opcoes.length !== 5 || opcoes.some((opcao) => !opcao.label || PROIBIDO.test(opcao.label))) return null;
  if (new Set(opcoes.map((opcao) => opcao.label.toLocaleLowerCase("pt-BR"))).size !== 5) return null;
  const resposta = bruto.answer.trim();
  const letra = /^\s*(?:letra|alternativa|op[cç][aã]o)?\s*\(?([A-E])\)?\s*[.):]?\s*$/i.exec(resposta)?.[1]?.toUpperCase();
  let certa = letra ? opcoes.findIndex((opcao) => opcao.key === letra) : -1;
  if (certa < 0) {
    const alvo = resposta.replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
    certa = opcoes.findIndex((opcao) => opcao.label.toLocaleLowerCase("pt-BR") === alvo);
  }
  if (certa < 0) return null;
  const why = bruto.why.trim().slice(0, 1200);
  if (!why) return null;
  const ordem = ordemDaQuestao(id, opcoes.length);
  const novaLetra = new Map(ordem.map((antiga, nova) => [LETRAS[antiga]!, LETRAS[nova]!]));
  return {
    id,
    stem: stem.slice(0, 900),
    choices: ordem.map((antiga, nova) => ({ key: LETRAS[nova]!, label: opcoes[antiga]!.label })),
    answer: novaLetra.get(LETRAS[certa]!)!,
    why: trocarLetrasCitadas(why, novaLetra),
    materia,
    tema: bruto.tema.replace(/\s+/g, " ").trim().slice(0, 60) || MATERIAS[materia].nome,
    estilo: (bruto.estilo.trim() || vaga.estilo).slice(0, 20),
  };
}

export type QuestaoPublica = Pick<QuestaoSimulado, "id" | "stem" | "choices" | "materia" | "tema" | "estilo">;
export function questaoPublica(questao: QuestaoSimulado): QuestaoPublica {
  return { id: questao.id, stem: questao.stem, choices: questao.choices, materia: questao.materia, tema: questao.tema, estilo: questao.estilo };
}
