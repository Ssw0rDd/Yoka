import type { Opcao, Resposta, ResultadoQuestao } from "@/lib/tutor/types";
import { ehSabado, semanaDaRedacao } from "@/lib/redacao/semana";

export const DIA_RE = /^\d{4}-\d{2}-\d{2}$/;

export type Liberacao = { tutorParaTodos: boolean; em: string | null; por: string | null };

export type SituacaoData = "confirmada" | "prevista";
export type DataVestibular = { data: string; situacao: SituacaoData };

export type QuestaoSimulado = {
  id: string;
  stem: string;
  choices: Opcao[];
  answer: string;
  why: string;
  materia: string;
  tema: string;
  estilo: string;
};

export type TamanhoSimulado = 10 | 20 | 30;
export const TAMANHOS: readonly TamanhoSimulado[] = [10, 20, 30];

export type StatusSimulado = "gerando" | "pronta" | "falhou";
export type ProvaSimulado = { id: string; tamanho: TamanhoSimulado; status: StatusSimulado; itens: QuestaoSimulado[] };
export type TemaRedacao = { titulo: string; textos: string[] };
export type TemaSemana = TemaRedacao & { semana: string; geradoEm: string };
export type TemaResumo = { tema: string; pessoas: number };

export type SimuladoDoDia = {
  dia: string;
  geradoEm: string;
  provas: ProvaSimulado[];
  temas: TemaResumo[];
};

export type ItemEntrega = { id: string; materia: string; tema: string; status: ResultadoQuestao["status"] };
export type EntregaSimulado = {
  provaId: string;
  dia: string;
  tamanho: TamanhoSimulado;
  respostas: Resposta[];
  resultados: ResultadoQuestao[];
  itens: ItemEntrega[];
  acertos: number;
  total: number;
  segundos: number | null;
  entregueEm: string;
};

export type EstadoErro = "pendente" | "revisada" | "dominada";
export type OrigemErro = { livraria: string; numero: number; pagina: number };
export type ErroCaderno = { id: string; questao: QuestaoSimulado; marcada: string; estado: EstadoErro; em: string; origem?: OrigemErro };

export type TipoItem = "estudo" | "revisao" | "simulado" | "redacao" | "descanso";
export const TIPOS_ITEM: readonly TipoItem[] = ["estudo", "revisao", "simulado", "redacao", "descanso"];
export type ItemCalendario = {
  id: string;
  dia: string;
  materia: string;
  titulo: string;
  tipo: TipoItem;
  minutos: number | null;
  feito: boolean;
  origem: "pessoa" | "yoka";
};

export type Competencia = { nota: number; comentario: string };
export type Redacao = {
  id: string;
  tema: string;
  texto: string;
  competencias: Competencia[];
  total: number;
  resumo: string;
  em: string;
  semana?: string;
};

export type StatusProvaPessoal = "gerando" | "pronta" | "falhou";
export type AcertoMateria = { materia: string; acertos: number; total: number };
export type EntregaPessoal = { acertos: number; total: number; segundos: number | null; entregueEm: string; porMateria: AcertoMateria[] };
export type EntregaLivraria = {
  itemId: string;
  titulo: string;
  exame: string;
  lingua: "ingles" | "espanhol" | null;
  respostas: { numero: number; letra: string }[];
  acertos: number;
  total: number;
  anuladas: number;
  porMateria: AcertoMateria[];
  segundos: number | null;
  entregueEm: string;
};
export type ProvaPessoal = {
  id: string;
  titulo: string;
  exame: string;
  nomeLivre?: string;
  materias: string[];
  foco: string;
  tamanho: number;
  prontas: number;
  status: StatusProvaPessoal;
  criadaEm: string;
  atualizadaEm: string;
  entrega: EntregaPessoal | null;
};

export type Preparo = {
  liberacao: Liberacao;
  datas: Record<string, DataVestibular>;
  simulados: SimuladoDoDia[];
  entregas: Record<string, EntregaSimulado[]>;
  erros: Record<string, ErroCaderno[]>;
  calendarios: Record<string, ItemCalendario[]>;
  dias: Record<string, string[]>;
  redacoes: Record<string, Redacao[]>;
  provasPessoais: Record<string, ProvaPessoal[]>;
  provasCriadas: Record<string, ContadorDoDia>;
  entregasLivraria: Record<string, EntregaLivraria[]>;
  temasRedacao: TemaSemana[];
};

export type ContadorDoDia = { dia: string; n: number };

export const LIMITES = {
  simulados: 30,
  entregas: 180,
  erros: 300,
  calendario: 600,
  dias: 400,
  redacoes: 50,
  provasPessoais: 6,
  entregasLivraria: 40,
  temasRedacao: 52,
} as const;

export function preparoVazio(liberado = false): Preparo {
  return {
    liberacao: { tutorParaTodos: liberado, em: null, por: null },
    datas: {}, simulados: [], entregas: {}, erros: {}, calendarios: {}, dias: {}, redacoes: {}, provasPessoais: {}, provasCriadas: {}, entregasLivraria: {},
    temasRedacao: [],
  };
}

const texto = (valor: unknown, teto: number) => (typeof valor === "string" ? valor.slice(0, teto) : "");
const iso = (valor: unknown) => (typeof valor === "string" && Number.isFinite(Date.parse(valor)) ? valor : null);
const objeto = (valor: unknown): Record<string, unknown> =>
  valor && typeof valor === "object" && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};
const lista = (valor: unknown): unknown[] => (Array.isArray(valor) ? valor : []);

function porPessoa<T>(bruto: unknown, ler: (item: unknown) => T | null, teto: number): Record<string, T[]> {
  const saida: Record<string, T[]> = {};
  for (const [id, itens] of Object.entries(objeto(bruto))) {
    if (!id) continue;
    const limpos = lista(itens).flatMap((item) => {
      const limpo = ler(item);
      return limpo ? [limpo] : [];
    });
    if (limpos.length) saida[id] = limpos.slice(-teto);
  }
  return saida;
}

function lerOpcoes(bruto: unknown): Opcao[] {
  return lista(bruto).flatMap((item) => {
    const o = objeto(item);
    const key = texto(o.key, 2).toUpperCase();
    const label = texto(o.label, 600);
    return /^[A-E]$/.test(key) && label ? [{ key, label }] : [];
  });
}

export function lerQuestao(bruto: unknown): QuestaoSimulado | null {
  const q = objeto(bruto);
  const choices = lerOpcoes(q.choices);
  const answer = texto(q.answer, 2).toUpperCase();
  const stem = texto(q.stem, 4000);
  if (!q.id || typeof q.id !== "string" || !stem || choices.length < 4 || !choices.some((c) => c.key === answer)) return null;
  return {
    id: q.id.slice(0, 40), stem, choices, answer,
    why: texto(q.why, 1500), materia: texto(q.materia, 40), tema: texto(q.tema, 80), estilo: texto(q.estilo, 40),
  };
}

function lerProva(bruto: unknown): ProvaSimulado | null {
  const p = objeto(bruto);
  const tamanho = Number(p.tamanho) as TamanhoSimulado;
  if (typeof p.id !== "string" || !TAMANHOS.includes(tamanho)) return null;
  const status: StatusSimulado = p.status === "pronta" || p.status === "falhou" ? p.status : "gerando";
  const itens = lista(p.itens).flatMap((item) => {
    const q = lerQuestao(item);
    return q ? [q] : [];
  });
  return { id: p.id, tamanho, status: status === "gerando" ? "falhou" : status, itens };
}

function lerSimulado(bruto: unknown): SimuladoDoDia | null {
  const s = objeto(bruto);
  if (typeof s.dia !== "string" || !DIA_RE.test(s.dia)) return null;
  return {
    dia: s.dia,
    geradoEm: iso(s.geradoEm) ?? new Date(0).toISOString(),
    provas: lista(s.provas).flatMap((item) => {
      const p = lerProva(item);
      return p ? [p] : [];
    }),
    temas: lista(s.temas).flatMap((item) => {
      const t = objeto(item);
      const tema = texto(t.tema, 80);
      const pessoas = Number(t.pessoas);
      return tema && Number.isInteger(pessoas) && pessoas > 0 ? [{ tema, pessoas }] : [];
    }).slice(0, 40),
  };
}

export function lerTemaSemana(bruto: unknown): TemaSemana | null {
  const t = objeto(bruto);
  const titulo = texto(t.titulo, 200).replace(/\s+/g, " ").trim();
  if (!ehSabado(t.semana) || titulo.length < 10) return null;
  return {
    semana: t.semana,
    titulo,
    textos: lista(t.textos).map((item) => texto(item, 900)).filter(Boolean).slice(0, 4),
    geradoEm: iso(t.geradoEm) ?? new Date(0).toISOString(),
  };
}

function lerTemasRedacao(p: Record<string, unknown>): TemaSemana[] {
  const brutos = p.temasRedacao === undefined
    ? lista(p.simulados)
      .map(objeto)
      .filter((s) => typeof s.dia === "string" && DIA_RE.test(s.dia) && objeto(s.redacao).titulo)
      .sort((a, b) => (String(a.dia) < String(b.dia) ? -1 : 1))
      .map((s) => ({
        ...objeto(s.redacao),
        semana: semanaDaRedacao(Date.parse(`${String(s.dia)}T12:00:00-03:00`)),
        geradoEm: s.geradoEm,
      }))
    : lista(p.temasRedacao);
  const porSemana = new Map<string, TemaSemana>();
  for (const item of brutos) {
    const tema = lerTemaSemana(item);
    if (tema) porSemana.set(tema.semana, tema);
  }
  return [...porSemana.values()].sort((a, b) => (a.semana < b.semana ? -1 : 1)).slice(-LIMITES.temasRedacao);
}

const STATUS = new Set(["certa", "parcial", "errada", "branco"]);

function lerEntrega(bruto: unknown): EntregaSimulado | null {
  const e = objeto(bruto);
  const tamanho = Number(e.tamanho) as TamanhoSimulado;
  if (typeof e.provaId !== "string" || typeof e.dia !== "string" || !DIA_RE.test(e.dia) || !TAMANHOS.includes(tamanho)) return null;
  const entregueEm = iso(e.entregueEm);
  if (!entregueEm) return null;
  const itens = lista(e.itens).flatMap((item) => {
    const i = objeto(item);
    return typeof i.id === "string" && STATUS.has(String(i.status))
      ? [{ id: i.id, materia: texto(i.materia, 40), tema: texto(i.tema, 80), status: i.status as ItemEntrega["status"] }]
      : [];
  });
  const resultados = lista(e.resultados).flatMap((item) => {
    const r = objeto(item);
    return typeof r.id === "string" && STATUS.has(String(r.status))
      ? [{ id: r.id, status: r.status as ResultadoQuestao["status"], answer: texto(r.answer, 4), explanation: texto(r.explanation, 1500) }]
      : [];
  });
  const respostas = lista(e.respostas).flatMap((item) => {
    const r = objeto(item);
    return typeof r.id === "string" ? [{ id: r.id, ...(typeof r.key === "string" ? { key: r.key.slice(0, 2) } : {}) }] : [];
  });
  const segundos = Number(e.segundos);
  return {
    provaId: e.provaId, dia: e.dia, tamanho, respostas, resultados, itens,
    acertos: itens.filter((i) => i.status === "certa").length,
    total: itens.length,
    segundos: Number.isFinite(segundos) && segundos > 0 ? Math.round(segundos) : null,
    entregueEm,
  };
}

function lerErro(bruto: unknown): ErroCaderno | null {
  const e = objeto(bruto);
  const questao = lerQuestao(e.questao);
  if (typeof e.id !== "string" || !questao) return null;
  const estado: EstadoErro = e.estado === "revisada" || e.estado === "dominada" ? e.estado : "pendente";
  const o = e.origem ? objeto(e.origem) : null;
  const origem = o && typeof o.livraria === "string" && /^lv-[a-f0-9]{12}$/.test(o.livraria) && Number.isInteger(Number(o.numero))
    ? { livraria: o.livraria, numero: Number(o.numero), pagina: Math.max(1, Math.floor(Number(o.pagina) || 1)) }
    : null;
  return { id: e.id, questao, marcada: texto(e.marcada, 2), estado, em: iso(e.em) ?? new Date(0).toISOString(), ...(origem ? { origem } : {}) };
}

export function lerEntregaLivraria(bruto: unknown): EntregaLivraria | null {
  const e = objeto(bruto);
  const entregueEm = iso(e.entregueEm);
  if (typeof e.itemId !== "string" || !/^lv-[a-f0-9]{12}$/.test(e.itemId) || !entregueEm) return null;
  const segundos = Number(e.segundos);
  return {
    itemId: e.itemId,
    titulo: texto(e.titulo, 120),
    exame: texto(e.exame, 40),
    lingua: e.lingua === "ingles" || e.lingua === "espanhol" ? e.lingua : null,
    respostas: lista(e.respostas).flatMap((item) => {
      const r = objeto(item);
      const numero = Number(r.numero);
      const letra = texto(r.letra, 1).toUpperCase();
      return Number.isInteger(numero) && numero > 0 && numero <= 300 && /^[A-E]$/.test(letra) ? [{ numero, letra }] : [];
    }).slice(0, 300),
    acertos: Math.max(0, Number(e.acertos) || 0),
    total: Math.max(0, Number(e.total) || 0),
    anuladas: Math.max(0, Number(e.anuladas) || 0),
    porMateria: lista(e.porMateria).flatMap((item) => {
      const m = objeto(item);
      return typeof m.materia === "string" ? [{ materia: m.materia.slice(0, 40), acertos: Number(m.acertos) || 0, total: Number(m.total) || 0 }] : [];
    }).slice(0, 20),
    segundos: e.segundos !== null && Number.isFinite(segundos) ? Math.max(0, Math.round(segundos)) : null,
    entregueEm,
  };
}

export function lerItemCalendario(bruto: unknown): ItemCalendario | null {
  const i = objeto(bruto);
  const tipo = TIPOS_ITEM.includes(i.tipo as TipoItem) ? (i.tipo as TipoItem) : null;
  const titulo = texto(i.titulo, 80).replace(/\s+/g, " ").trim();
  if (typeof i.id !== "string" || typeof i.dia !== "string" || !DIA_RE.test(i.dia) || !tipo || !titulo) return null;
  const minutos = Number(i.minutos);
  return {
    id: i.id.slice(0, 40),
    dia: i.dia,
    materia: texto(i.materia, 40),
    titulo,
    tipo,
    minutos: Number.isInteger(minutos) && minutos >= 5 && minutos <= 600 ? minutos : null,
    feito: Boolean(i.feito),
    origem: i.origem === "yoka" ? "yoka" : "pessoa",
  };
}

function lerRedacao(bruto: unknown): Redacao | null {
  const r = objeto(bruto);
  const competencias = lista(r.competencias).map((item) => {
    const c = objeto(item);
    return { nota: Number(c.nota), comentario: texto(c.comentario, 1500) };
  });
  if (typeof r.id !== "string" || competencias.length !== 5 || competencias.some((c) => !NOTAS_COMPETENCIA.includes(c.nota))) return null;
  return {
    id: r.id,
    tema: texto(r.tema, 200),
    texto: texto(r.texto, 6000),
    competencias,
    total: competencias.reduce((soma, c) => soma + c.nota, 0),
    resumo: texto(r.resumo, 1500),
    em: iso(r.em) ?? new Date(0).toISOString(),
    ...(ehSabado(r.semana) ? { semana: r.semana } : {}),
  };
}

export const NOTAS_COMPETENCIA: readonly number[] = [0, 40, 80, 120, 160, 200];

const STATUS_PESSOAL = new Set(["gerando", "pronta", "falhou"]);

export function lerProvaPessoal(bruto: unknown): ProvaPessoal | null {
  const p = objeto(bruto);
  const tamanho = Number(p.tamanho);
  const criadaEm = iso(p.criadaEm);
  if (typeof p.id !== "string" || !/^[a-z0-9-]{6,60}$/.test(p.id) || !Number.isInteger(tamanho) || tamanho < 1 || tamanho > 200 || !criadaEm) return null;
  const prontas = Number(p.prontas);
  const e = p.entrega ? objeto(p.entrega) : null;
  const entregueEm = e ? iso(e.entregueEm) : null;
  const entrega: EntregaPessoal | null = e && entregueEm
    ? {
        acertos: Math.max(0, Number(e.acertos) || 0),
        total: Math.max(0, Number(e.total) || 0),
        segundos: Number.isFinite(Number(e.segundos)) && e.segundos !== null ? Number(e.segundos) : null,
        entregueEm,
        porMateria: lista(e.porMateria).flatMap((item) => {
          const m = objeto(item);
          return typeof m.materia === "string" ? [{ materia: m.materia.slice(0, 40), acertos: Number(m.acertos) || 0, total: Number(m.total) || 0 }] : [];
        }),
      }
    : null;
  return {
    id: p.id,
    titulo: texto(p.titulo, 80) || "Minha prova",
    exame: texto(p.exame, 40),
    ...(typeof p.nomeLivre === "string" && p.nomeLivre ? { nomeLivre: p.nomeLivre.slice(0, 60) } : {}),
    materias: lista(p.materias).filter((m): m is string => typeof m === "string").map((m) => m.slice(0, 40)).slice(0, 20),
    foco: texto(p.foco, 200),
    tamanho,
    prontas: Number.isInteger(prontas) ? Math.max(0, Math.min(tamanho, prontas)) : 0,
    status: STATUS_PESSOAL.has(String(p.status)) ? (p.status as StatusProvaPessoal) : "falhou",
    criadaEm,
    atualizadaEm: iso(p.atualizadaEm) ?? criadaEm,
    entrega,
  };
}

export function lerPreparo(bruto: unknown, cadernoExistente: boolean): Preparo {
  if (bruto === undefined) return preparoVazio(cadernoExistente);
  const p = objeto(bruto);
  const l = objeto(p.liberacao);
  const datas: Record<string, DataVestibular> = {};
  for (const [id, item] of Object.entries(objeto(p.datas))) {
    const d = objeto(item);
    if (id && typeof d.data === "string" && DIA_RE.test(d.data)) {
      datas[id] = { data: d.data, situacao: d.situacao === "confirmada" ? "confirmada" : "prevista" };
    }
  }
  const provasCriadas: Record<string, ContadorDoDia> = {};
  for (const [id, item] of Object.entries(objeto(p.provasCriadas))) {
    const c = objeto(item);
    const n = Number(c.n);
    if (id && typeof c.dia === "string" && DIA_RE.test(c.dia) && Number.isInteger(n) && n > 0) provasCriadas[id] = { dia: c.dia, n: Math.min(n, 1000) };
  }
  const dias: Record<string, string[]> = {};
  for (const [id, item] of Object.entries(objeto(p.dias))) {
    const limpos = [...new Set(lista(item).filter((d): d is string => typeof d === "string" && DIA_RE.test(d)))].sort();
    if (id && limpos.length) dias[id] = limpos.slice(-LIMITES.dias);
  }
  return {
    liberacao: {
      tutorParaTodos: l.tutorParaTodos === undefined ? cadernoExistente : Boolean(l.tutorParaTodos),
      em: iso(l.em),
      por: typeof l.por === "string" ? l.por : null,
    },
    datas,
    simulados: lista(p.simulados).flatMap((item) => {
      const s = lerSimulado(item);
      return s ? [s] : [];
    }).slice(-LIMITES.simulados),
    entregas: porPessoa(p.entregas, lerEntrega, LIMITES.entregas),
    erros: porPessoa(p.erros, lerErro, LIMITES.erros),
    calendarios: porPessoa(p.calendarios, lerItemCalendario, LIMITES.calendario),
    dias,
    redacoes: porPessoa(p.redacoes, lerRedacao, LIMITES.redacoes),
    provasPessoais: porPessoa(p.provasPessoais, lerProvaPessoal, LIMITES.provasPessoais),
    provasCriadas,
    entregasLivraria: porPessoa(p.entregasLivraria, lerEntregaLivraria, LIMITES.entregasLivraria),
    temasRedacao: lerTemasRedacao(p),
  };
}

export function preparoSemPessoa(preparo: Preparo, userId: string): Preparo {
  const sem = <T>(registro: Record<string, T>) => {
    const copia = { ...registro };
    delete copia[userId];
    return copia;
  };
  return {
    ...preparo,
    entregas: sem(preparo.entregas),
    erros: sem(preparo.erros),
    calendarios: sem(preparo.calendarios),
    dias: sem(preparo.dias),
    redacoes: sem(preparo.redacoes),
    provasPessoais: sem(preparo.provasPessoais),
    provasCriadas: sem(preparo.provasCriadas),
    entregasLivraria: sem(preparo.entregasLivraria ?? {}),
  };
}
