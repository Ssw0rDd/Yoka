import type { ChatPublico, VestibularChat } from "@/lib/diario/diario";
import type { EntregaPessoal, EntregaSimulado, ItemCalendario, OrigemErro, Redacao, TemaRedacao, TipoItem } from "@/lib/diario/preparo";
import type { ProvaPessoalPublica } from "@/lib/simulado/provas-pessoais";
import type { Resposta, ResultadoQuestao } from "@/lib/tutor/types";
import type { ResumoPreparo } from "@/lib/preparo/resumo";
import type { QuestaoPublica } from "@/lib/simulado/questoes";
import { json, pedir } from "./api";

export type DataProva = { data: string; situacao: "confirmada" | "prevista"; fase: string; dias: number | null } | null;
export type EntregaComPosicao = EntregaSimulado & { percentil: number | null; pessoas: number };
export type ProvaDoDia = {
  id: string | null;
  tamanho: 10 | 20 | 30;
  status: "gerando" | "pronta" | "falhou";
  questoes: QuestaoPublica[];
  entrega: EntregaComPosicao | null;
};
export type SimuladoHoje = { dia: string; gerando: boolean; provas: ProvaDoDia[]; temas: string[] };
export type SemanaRedacao = { inicio: string; dias: number; trocaEm: string };
export type Redacoes = { semana: SemanaRedacao; tema: TemaRedacao | null; gerandoTema: boolean; redacoes: Redacao[] };
export type ErroPublico = {
  id: string;
  estado: "pendente" | "revisada" | "dominada";
  em: string;
  marcada: string;
  questao: QuestaoPublica;
  origem?: OrigemErro;
};
export type Calendario = { hoje: string; itens: ItemCalendario[]; provas: { dia: string; nome: string; situacao: string | null }[]; rotinaDias: string[] };
export type LimitesProva = { porDia: number; hoje: number; min: number; max: number; passo: number };
export type ProvaAberta = {
  prova: ProvaPessoalPublica;
  questoes: QuestaoPublica[];
  correcao: { respostas: Resposta[]; resultados: ResultadoQuestao[] } | null;
};
export type EntregaProva = { entrega: EntregaPessoal; respostas: Resposta[]; resultados: ResultadoQuestao[]; erros: number };
export type ItemProposto = { dia: string; materia?: string; titulo: string; tipo: TipoItem; minutos?: number | null };

const SEM_CACHE: RequestInit = { cache: "no-store" };

export const apiPreparo = {
  resumo: () => pedir<ResumoPreparo>("/api/preparo", SEM_CACHE),
  datas: () => pedir<{ hoje: string; datas: Record<string, DataProva> }>("/api/vestibulares", SEM_CACHE),
  criarPreparatorio: (vestibular: VestibularChat) => pedir<{ chat: ChatPublico }>("/api/chats", json("POST", { vestibular })),

  simuladoHoje: () => pedir<SimuladoHoje>("/api/simulados/hoje", SEM_CACHE),
  entregar: (id: string, respostas: { id: string; key?: string }[], segundos: number | null) =>
    pedir<{ entrega: EntregaComPosicao }>(`/api/simulados/${encodeURIComponent(id)}/entrega`, json("POST", { respostas, segundos })),

  erros: () => pedir<{ erros: ErroPublico[] }>("/api/erros", SEM_CACHE),
  refazerErro: (id: string, resposta: string) =>
    pedir<{ estado: ErroPublico["estado"]; certa: boolean; answer: string; why: string }>("/api/erros", json("PATCH", { id, resposta })),
  revisarErros: (ids: string[]) => pedir<{ texto: string; materia: string; ids: string[] }>("/api/erros/revisao", json("POST", { ids })),
  marcarErro: (id: string, estado: ErroPublico["estado"]) => pedir<{ estado: ErroPublico["estado"] }>("/api/erros", json("PATCH", { id, estado })),

  calendario: (de: string, ate: string) => pedir<Calendario>(`/api/calendario?de=${de}&ate=${ate}`, SEM_CACHE),
  criarItem: (item: ItemProposto) => pedir<{ item: ItemCalendario }>("/api/calendario", json("POST", item)),
  mudarItem: (id: string, mudanca: Partial<ItemCalendario>) => pedir<{ item: ItemCalendario }>("/api/calendario", json("PATCH", { id, ...mudanca })),
  apagarItem: (id: string) => pedir<void>(`/api/calendario?id=${encodeURIComponent(id)}`, { method: "DELETE" }),
  proporCalendario: (pedido: string, de: string, ate: string) =>
    pedir<{ resumo: string; itens: ItemProposto[] }>("/api/calendario/ia", json("POST", { pedido, de, ate })),
  aplicarCalendario: (itens: ItemProposto[], de: string, ate: string, substituir: boolean) =>
    pedir<{ criados: number; recusados: number }>("/api/calendario/lote", json("POST", { itens, de, ate, substituir })),

  redacoes: () => pedir<Redacoes>("/api/redacoes", SEM_CACHE),
  corrigirRedacao: (tema: string, texto: string, chatId?: string) =>
    pedir<{ redacao: Redacao; chat: ChatPublico | null }>("/api/redacoes", json("POST", { tema, texto, ...(chatId ? { chatId } : {}) })),

  provas: () => pedir<{ provas: ProvaPessoalPublica[]; limites: LimitesProva }>("/api/provas", SEM_CACHE),
  criarProva: (pedido: { exame: string; nomeLivre?: string; materias: string[]; tamanho: number; foco?: string }) =>
    pedir<{ prova: ProvaPessoalPublica }>("/api/provas", json("POST", pedido)),
  prova: (id: string) => pedir<ProvaAberta>(`/api/provas/${encodeURIComponent(id)}`, SEM_CACHE),
  acaoProva: (id: string, acao: "continuar" | "parar") => pedir<{ prova: ProvaPessoalPublica }>(`/api/provas/${encodeURIComponent(id)}`, json("POST", { acao })),
  apagarProva: (id: string) => pedir<void>(`/api/provas/${encodeURIComponent(id)}`, { method: "DELETE" }),
  entregarProva: (id: string, respostas: { id: string; key?: string }[], segundos: number | null) =>
    pedir<EntregaProva>(`/api/provas/${encodeURIComponent(id)}/entrega`, json("POST", { respostas, segundos })),
};
