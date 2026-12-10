import type { DesafioPublico } from "@/lib/desafio/jogar";
import type { ArquivoLido } from "@/lib/arquivos/texto";
import type { Tom } from "./tom";

export type Funcao =
  | "triagem"
  | "pesquisa"
  | "escrita"
  | "prova"
  | "correcao"
  | "memoria"
  | "mapa"
  | "cartoes"
  | "desafio"
  | "resumo"
  | "explicar_de_volta"
  | "visao"
  | "conserto"
  | "simulado"
  | "calendario"
  | "redacao"
  | "acervo";

export type Memoria = {
  subject: string;
  level: string;
  goal: string;
  summary: string;
  strengths: string[];
  gaps: string[];
};

export type Linha = {
  role: "aluno" | "tutor";
  text: string;
  playground?: string;
  figura?: boolean;
  forma?: string;
  arquivo?: ArquivoLido;
};

export type Etapa = { id: "entender" | "buscar" | "escrever" | "desenhar" | "revisar"; detalhe?: string };

export const ETAPAS: readonly Etapa["id"][] = ["entender", "buscar", "escrever", "desenhar", "revisar"];

const TETO_DETALHE = 80;

export function etapaValida(bruto: unknown): Etapa | null {
  if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return null;
  const { id, detalhe } = bruto as { id?: unknown; detalhe?: unknown };
  if (typeof id !== "string" || !(ETAPAS as readonly string[]).includes(id)) return null;
  if (detalhe !== undefined && typeof detalhe !== "string") return null;
  const texto = (detalhe ?? "")
    .replace(/[\u0000-\u001f\u007f​-‏‪-‮⁠-⁤﻿]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const seguro = texto && !/https?:|www\.|:\/\/|[<>]/i.test(texto)
    ? texto.length > TETO_DETALHE ? `${texto.slice(0, TETO_DETALHE - 1).trimEnd()}…` : texto
    : "";
  return seguro ? { id: id as Etapa["id"], detalhe: seguro } : { id: id as Etapa["id"] };
}

export type NoMapa = {
  id: string;
  title: string;
  parentId: string | null;
  mastery: "novo" | "estudando" | "firme";
  manual?: boolean;
};

export type Sessao = {
  chatId: string;
  memory: Memoria;
  recent: Linha[];
  mindMap: NoMapa[];
  cartoes?: string[];
  titulo?: string;
  tom?: Tom;
  jeito?: string;
  exemplos?: boolean;
  figuras?: boolean;
  falaEmCurso?: string;
  vestibular?: string;
};

export type Opcao = { key: string; label: string };

export type Fonte = { id: string; url: string; title: string; snippet: string; citada?: boolean };
export type Imagem = { id: string; url: string; title: string };

export type TipoQuestao = "multipla" | "escrita" | "rascunho";

export type ItemProva = { id: string; kind: TipoQuestao; stem: string; choices: Opcao[] };

export type GabaritoItem = {
  id: string;
  kind: TipoQuestao;
  stem: string;
  choices: Opcao[];
  answer: string;
  why: string;
};
export type Gabarito = { provaId?: string; items: GabaritoItem[] };

export type Resposta = { id: string; key?: string; text?: string };

export type StatusQuestao = "certa" | "parcial" | "errada" | "branco";

export type ResultadoQuestao = {
  id: string;
  status: StatusQuestao;
  answer: string;
  explanation: string;
  why?: string;
};

export type ProvaPublica = {
  id: string;
  revisao?: number;
  ambiguas?: string[];
  createdAt: string;
  correctedAt?: string;
  items: ItemProva[];
  respostas: Resposta[] | null;
  resultados: ResultadoQuestao[] | null;
  score: number | null;
  praise: string;
  critique: string;
};

export type Correcao = {
  provaId: string | undefined;
  respostas: Resposta[];
  resultados: ResultadoQuestao[];
  score: number;
  praise: string;
  critique: string;
};

export type Cartao = {
  id: string;
  frente: string;
  verso: string;
  caixa: number;
  proxima: string;
};

export type CorrecaoItem = { id: string; answer: string; correct: boolean };

export type Playground = { title: string; html: string };

export type TurnoPublico = {
  mode: "perguntar" | "explicar" | "corrigir" | "cartoes" | "erro";
  question: string;
  options: Opcao[];
  explanation: string;
  speechText: string;
  destaque?: string;
  forma?: string;
  sources: Fonte[];
  images: Imagem[];
  playground: Playground | null;
  figura: string | null;
  praise: string;
  critique: string;
  mindMap?: NoMapa[];
  exam: ItemProva[] | null;
  shownAnswers: CorrecaoItem[];
  error: string;
  provaId?: string;
  results?: ResultadoQuestao[];
  score?: number;
  cardCount?: number;
};

export type Entrada =
  | { type: "fala"; text: string; imagem?: string; arquivo?: ArquivoLido }
  | { type: "escolha"; key: string; label: string }
  | { type: "prova" }
  | { type: "cartoes" }
  | { type: "desafio" }
  | { type: "resumo" }
  | { type: "explicar_de_volta"; text: string }
  | { type: "tentativa"; answers: Resposta[]; provaId?: string }
  | { type: "voz"; text: string; cortou?: boolean };

export type ParteModelo = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
export type MensagemModelo = { role: "system"; content: string } | { role: "user"; content: string | ParteModelo[] };

export function textoDaMensagem(mensagem: MensagemModelo | undefined): string {
  if (!mensagem) return "";
  if (typeof mensagem.content === "string") return mensagem.content;
  return mensagem.content.flatMap((parte) => (parte.type === "text" ? [parte.text] : [])).join("\n");
}

export type Portas = {
  complete: (
    funcao: Funcao,
    messages: MensagemModelo[],
    onPartial?: (bruto: string) => void,
    extra?: { aceitar?: (bruto: string) => boolean; signal?: AbortSignal; voz?: boolean },
  ) => Promise<string>;
  onWriting?: (texto: string) => void;
  onEtapa?: (etapa: Etapa) => void;
  search: (query: string, signal?: AbortSignal) => Promise<{ sources: Fonte[]; images: Imagem[] }>;
  loadExam: (chatId: string) => Promise<Gabarito | null>;
  saveExam: (chatId: string, exam: Gabarito | null) => Promise<void>;
  signal?: AbortSignal;
  julgar?: (
    pedido: string,
    memoria: Pick<Memoria, "subject" | "level" | "goal">,
    signal?: AbortSignal,
  ) => Promise<{ rota: "explicar" | "perguntar" | "prova" | "cartoes"; confianca: number; abuso: number } | null>;
};

export type CodigoFalha = "conta" | "indisponivel" | "incompleto" | "sem-prova" | "outro";

export type Resultado = {
  turn: TurnoPublico;
  memory: Memoria;
  mindMap: NoMapa[];
  falha?: CodigoFalha;
  titulo?: string;
  prova?: ProvaPublica;
  correcao?: Correcao;
  cartoes?: { frente: string; verso: string }[];
  desafio?: DesafioPublico;
  desafioGabarito?: Gabarito;
  imagemDescricao?: string;
};

export function memoriaVazia(): Memoria {
  return { subject: "", level: "", goal: "", summary: "", strengths: [], gaps: [] };
}

export function turnoVazio(parcial: Partial<TurnoPublico> = {}): TurnoPublico {
  return {
    mode: "erro",
    question: "",
    options: [],
    explanation: "",
    speechText: "",
    sources: [],
    images: [],
    playground: null,
    figura: null,
    praise: "",
    critique: "",
    exam: null,
    shownAnswers: [],
    error: "",
    ...parcial,
  };
}

export function textoDosCartoes(quantos: number): string {
  return quantos === 1
    ? "Fiz 1 cartão de revisão com o que estudamos. Ele está no painel ao lado."
    : `Fiz ${quantos} cartões de revisão com o que estudamos. Eles estão no painel ao lado.`;
}

export function textoDoTurno(turno: TurnoPublico): string {
  if (turno.mode === "erro") return turno.error;
  if (turno.mode === "perguntar") return turno.question;
  if (turno.mode === "corrigir") {
    return [turno.praise, turno.critique].filter(Boolean).join("\n\n");
  }
  return turno.explanation;
}
