import { z } from "zod";
import type { DiarioArquivo } from "@/lib/diario/arquivo";
import { LIMITES, type Preparo, type TemaRedacao, type TemaSemana } from "@/lib/diario/preparo";
import { detalheDeUso } from "@/lib/admin/log";
import { pedirJson, SemModelo } from "@/lib/preparo/modelo";
import { PROMPT_TEMA_REDACAO } from "@/lib/preparo/prompts";
import { diasParaTrocar, semanaDaRedacao, semanaSeguinte, trocaEm } from "./semana";

const ESPERA_NOVA_TENTATIVA_MS = 10 * 60_000;
const SEMANAS_COM_TEXTOS = 4;

export type PedirTema = (semana: string, evitar: string[]) => Promise<TemaRedacao>;

type Estado = { porSemana: Map<string, Promise<void>>; ultimaTentativa: Map<string, number> };
type AmbienteGlobal = typeof globalThis & { __yokaTemaSemana?: Estado };

function estado(): Estado {
  const global = globalThis as AmbienteGlobal;
  return global.__yokaTemaSemana ??= { porSemana: new Map(), ultimaTentativa: new Map() };
}

const temasDe = (preparo: Readonly<Preparo>): readonly TemaSemana[] => preparo.temasRedacao ?? [];

export function temaDaSemana(preparo: Readonly<Preparo>, semana: string): TemaSemana | null {
  return temasDe(preparo).find((tema) => tema.semana === semana) ?? null;
}

export function comTemaSemana(preparo: Preparo, tema: TemaSemana, forcar = false): Preparo {
  const atuais = temasDe(preparo);
  if (!forcar && atuais.some((item) => item.semana === tema.semana)) return preparo;
  const ordenados = [...atuais.filter((item) => item.semana !== tema.semana), tema]
    .sort((a, b) => (a.semana < b.semana ? -1 : 1))
    .slice(-LIMITES.temasRedacao);
  const corte = ordenados.length - SEMANAS_COM_TEXTOS;
  return { ...preparo, temasRedacao: ordenados.map((item, i) => (i < corte && item.textos.length ? { ...item, textos: [] } : item)) };
}

export type TemaVigente = { semana: string; dias: number; trocaEm: string; tema: TemaRedacao | null; gerando: boolean };

export function temaVigente(preparo: Readonly<Preparo>, agora = Date.now()): TemaVigente {
  const semana = semanaDaRedacao(agora);
  const tema = temaDaSemana(preparo, semana);
  return {
    semana,
    dias: diasParaTrocar(agora),
    trocaEm: trocaEm(semana),
    tema: tema ? { titulo: tema.titulo, textos: tema.textos } : null,
    gerando: estado().porSemana.has(semana),
  };
}

export function normalizarTitulo(titulo: string): string {
  return titulo
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/^(?:os )?(?:desafios|caminhos) (?:para|de) /, "")
    .trim();
}

export function pedidoDoTema(semana: string, evitar: readonly string[]): string {
  const [ano, mes, dia] = semana.split("-");
  const pedido = `<pedido>Tema de redação da semana que começa no sábado ${dia}/${mes}/${ano}. Vale para todo mundo até a sexta.</pedido>`;
  if (!evitar.length) return pedido;
  return `${pedido}\n<evitar>\n${evitar.map((titulo) => `- ${titulo.replace(/[<>]/g, "")}`).join("\n")}\n</evitar>`;
}

const temaSchema = z.object({ titulo: z.string().min(10), textos: z.array(z.string()).min(1) });

function limpar(tema: TemaRedacao): TemaRedacao {
  return {
    titulo: tema.titulo.replace(/\s+/g, " ").trim().slice(0, 200),
    textos: tema.textos.map((texto) => texto.replace(/\s+/g, " ").trim().slice(0, 900)).filter(Boolean).slice(0, 4),
  };
}

function pedirTemaPadrao(diario: DiarioArquivo): PedirTema {
  const registrar = (uso: Parameters<typeof detalheDeUso>[0]) => diario.registrarLog("modelo", detalheDeUso(uso));
  return async (semana, evitar) => pedirJson("redacao", PROMPT_TEMA_REDACAO, pedidoDoTema(semana, evitar), temaSchema, { prioridade: -1, registrar });
}

async function executar(diario: DiarioArquivo, semana: string, agora: number, forcar: boolean, pedir: PedirTema) {
  const evitar = temasDe(diario.preparoAtual()).map((tema) => tema.titulo);
  const usados = new Set(evitar.map(normalizarTitulo));
  let tema: TemaRedacao;
  try {
    tema = limpar(await pedir(semana, evitar));
  } catch (erro) {
    diario.registrarLog("simulado", `${semana}: tema da semana falhou${erro instanceof SemModelo ? " (sem chave)" : ""}`);
    return;
  }
  let repetido = usados.has(normalizarTitulo(tema.titulo));
  if (repetido) {
    const outro = await pedir(semana, evitar).then(limpar, () => null);
    if (outro) {
      tema = outro;
      repetido = usados.has(normalizarTitulo(outro.titulo));
    }
  }
  if (tema.titulo.length < 10) {
    diario.registrarLog("simulado", `${semana}: tema da semana falhou (título curto)`);
    return;
  }
  const novo: TemaSemana = { semana, geradoEm: new Date(agora).toISOString(), ...tema };
  await diario.alterarPreparo((preparo) => ({ preparo: comTemaSemana(preparo, novo, forcar), valor: undefined }));
  diario.registrarLog("simulado", `${semana}: tema da semana ${repetido ? "repetido" : "ok"}`);
}

export function gerarTemaDaSemana(
  diario: DiarioArquivo,
  opcoes: { semana?: string; agora?: number; forcar?: boolean; pedirTema?: PedirTema } = {},
): Promise<void> {
  const agora = opcoes.agora ?? Date.now();
  const semana = opcoes.semana ?? semanaDaRedacao(agora);
  const atual = estado();
  const andamento = atual.porSemana.get(semana);
  if (andamento) return andamento;
  if (!opcoes.forcar && temaDaSemana(diario.preparoAtual(), semana)) return Promise.resolve();
  atual.ultimaTentativa.set(semana, agora);
  const promessa = executar(diario, semana, agora, Boolean(opcoes.forcar), opcoes.pedirTema ?? pedirTemaPadrao(diario))
    .catch(() => {
      diario.registrarLog("simulado", `${semana}: não consegui gravar o tema da semana`);
    })
    .finally(() => {
      atual.porSemana.delete(semana);
    });
  atual.porSemana.set(semana, promessa);
  return promessa;
}

function precisaGerar(diario: DiarioArquivo, semana: string, agora: number): boolean {
  const atual = estado();
  if (temaDaSemana(diario.preparoAtual(), semana) || atual.porSemana.has(semana)) return false;
  const ultima = atual.ultimaTentativa.get(semana);
  return ultima === undefined || agora - ultima >= ESPERA_NOVA_TENTATIVA_MS;
}

export async function garantirTemaDaSemana(diario: DiarioArquivo, agora = Date.now(), pedirTema?: PedirTema): Promise<void> {
  const semana = semanaDaRedacao(agora);
  const extra = pedirTema ? { pedirTema } : {};
  if (precisaGerar(diario, semana, agora)) await gerarTemaDaSemana(diario, { semana, agora, ...extra });
  if (diasParaTrocar(agora) !== 1) return;
  const proxima = semanaSeguinte(semana);
  if (precisaGerar(diario, proxima, agora)) await gerarTemaDaSemana(diario, { semana: proxima, agora, ...extra });
}

export function esquecerTemaSemana() {
  const atual = estado();
  atual.porSemana.clear();
  atual.ultimaTentativa.clear();
}
