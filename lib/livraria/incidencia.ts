import { exameDe, type IdMateria } from "@/lib/vestibular/catalogo";
import { lerConteudoAcervo, listarAcervo, versaoDoAcervo } from "./armazem";
import { contarIncidencia, questoesUnicas, type AcervoCarregado, type Incidencia, type QuestaoDeExemplo } from "./referencias";
import type { ConteudoAcervo, EditalExtraido, ItemAcervo, QuestaoAcervo } from "./tipos";

export {
  exameDoEstilo, linhaDeIncidencia, pareceCopia, referenciasPara, type AcervoCarregado, type Incidencia,
} from "./referencias";

type Cache = { versao: number; conteudos: Map<string, { em: string; conteudo: ConteudoAcervo }> };
type AmbienteGlobal = typeof globalThis & { __yokaIncidencia?: Cache };

function cache(): Cache {
  const global = globalThis as AmbienteGlobal;
  return (global.__yokaIncidencia ??= { versao: -1, conteudos: new Map() });
}

async function conteudoDe(item: ItemAcervo): Promise<ConteudoAcervo | null> {
  const atual = cache();
  const guardado = atual.conteudos.get(item.id);
  if (guardado && guardado.em === item.atualizadoEm) return guardado.conteudo;
  const lido = await lerConteudoAcervo(item.id);
  if (!lido) return null;
  const conteudo = { ...lido, paginas: [] };
  atual.conteudos.set(item.id, { em: item.atualizadoEm, conteudo });
  return conteudo;
}

async function itensDo(exame: string, tipo: ItemAcervo["tipo"], publicados: boolean): Promise<{ item: ItemAcervo; conteudo: ConteudoAcervo }[]> {
  const atual = cache();
  const versao = versaoDoAcervo();
  const todos = await listarAcervo();
  if (atual.versao !== versao) {
    const vivos = new Set(todos.map((item) => item.id));
    for (const id of atual.conteudos.keys()) if (!vivos.has(id)) atual.conteudos.delete(id);
    atual.versao = versao;
  }
  const itens = todos
    .filter((item) => item.exame === exame && item.tipo === tipo && (item.status === "publicada" || (!publicados && item.status === "revisar")))
    .sort((a, b) => b.ano - a.ano || a.rotulo.localeCompare(b.rotulo));
  const saida: { item: ItemAcervo; conteudo: ConteudoAcervo }[] = [];
  for (const item of itens) {
    const conteudo = await conteudoDe(item);
    if (conteudo) saida.push({ item, conteudo });
  }
  return saida;
}

export async function incidenciaDe(exame: string): Promise<Incidencia | null> {
  try {
    return contarIncidencia(exame, await itensDo(exame, "prova", true));
  } catch {
    return null;
  }
}

export async function temasUsadosNoAcervo(exame: string): Promise<Partial<Record<IdMateria, string[]>>> {
  try {
    const contagem = contarIncidencia(exame, await itensDo(exame, "prova", false));
    if (!contagem) return {};
    return Object.fromEntries(Object.entries(contagem.temas).map(([materia, lista]) => [materia, (lista ?? []).map((item) => item.tema)]));
  } catch {
    return {};
  }
}

export async function editalDe(exame: string): Promise<EditalExtraido | null> {
  try {
    return (await itensDo(exame, "edital", true))[0]?.conteudo.edital ?? null;
  } catch {
    return null;
  }
}

function exemplosDe(exame: string, provas: { item: ItemAcervo; conteudo: ConteudoAcervo }[]): QuestaoDeExemplo[] {
  const sigla = exameDe(exame)?.sigla ?? exame.toUpperCase();
  return provas.flatMap(({ item, conteudo }) => questoesUnicas(conteudo.questoes)
    .filter((questao): questao is QuestaoAcervo & { materia: IdMateria } => Boolean(questao.materia) && !questao.figura && questao.stem.length >= 60 && questao.choices.length >= 4)
    .map((questao) => ({
      materia: questao.materia,
      tema: questao.tema,
      stem: questao.stem,
      choices: questao.choices,
      origem: `${sigla} ${item.ano}, questão ${questao.numero}`,
    })));
}

export async function carregarAcervoDoExame(exame: string): Promise<AcervoCarregado> {
  try {
    const provas = await itensDo(exame, "prova", true);
    return { exame, incidencia: contarIncidencia(exame, provas), edital: await editalDe(exame), exemplos: exemplosDe(exame, provas) };
  } catch {
    return { exame, incidencia: null, edital: null, exemplos: [] };
  }
}

export async function carregarAcervos(exames: readonly string[]): Promise<Map<string, AcervoCarregado>> {
  const mapa = new Map<string, AcervoCarregado>();
  for (const exame of new Set(exames)) mapa.set(exame, await carregarAcervoDoExame(exame));
  return mapa;
}
