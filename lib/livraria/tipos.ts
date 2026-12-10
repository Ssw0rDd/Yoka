import type { IdMateria } from "@/lib/vestibular/catalogo";

export type TipoAcervo = "prova" | "edital";
export type StatusAcervo = "enviando" | "processando" | "revisar" | "publicada" | "falhou";
export type Lingua = "ingles" | "espanhol";
export const LINGUAS: readonly Lingua[] = ["ingles", "espanhol"];

export type ItemAcervo = {
  id: string;
  tipo: TipoAcervo;
  exame: string;
  ano: number;
  rotulo: string;
  status: StatusAcervo;
  paginas: number;
  questoes: number;
  indexadas: number;
  temGabarito: boolean;
  bytes: number;
  aviso: string;
  criadoEm: string;
  atualizadoEm: string;
  publicadoEm: string | null;
  por: string;
  fonte?: string;
};

export type Chave = "A" | "B" | "C" | "D" | "E" | "X";
export type EntradaGabarito = Chave | { ingles: Chave; espanhol: Chave };
export type Gabarito = Record<string, EntradaGabarito>;

export type Alternativa = { key: string; label: string };

export type QuestaoAcervo = {
  numero: number;
  lingua?: Lingua;
  pagina: number;
  bruto: string;
  materia: IdMateria | "";
  tema: string;
  stem: string;
  choices: Alternativa[];
  figura: boolean;
};

export type EditalExtraido = {
  temas: Partial<Record<IdMateria, string[]>>;
  obras: string[];
};

export type ConteudoAcervo = {
  paginas: string[];
  questoes: QuestaoAcervo[];
  gabarito: Gabarito;
  edital: EditalExtraido | null;
};

export const conteudoVazio = (): ConteudoAcervo => ({ paginas: [], questoes: [], gabarito: {}, edital: null });

export const ID_ACERVO = /^lv-[a-f0-9]{12}$/;
export const ANO_MIN = 1998;
export const ANO_MAX = 2100;
export const TETO_PDF = 40 * 1024 * 1024;
export const TAMANHO_PARTE = 4 * 1024 * 1024;
export const TETO_PAGINAS = 400;
