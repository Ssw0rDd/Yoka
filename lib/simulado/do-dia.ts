import { z } from "zod";
import type { DiarioArquivo } from "@/lib/diario/arquivo";
import { LIMITES, TAMANHOS, type Preparo, type ProvaSimulado, type SimuladoDoDia, type TemaRedacao } from "@/lib/diario/preparo";
import { detalheDeUso } from "@/lib/admin/log";
import { diaEmSaoPaulo } from "@/lib/planos/planos";
import { pedirJson, SemModelo } from "@/lib/preparo/modelo";
import { PROMPT_SIMULADO, PROMPT_TEMA_REDACAO } from "@/lib/preparo/prompts";
import { gerarProva, type PedirBloco } from "./gerar";
import { blocoSimuladoSchema, chaveDoEnunciado } from "./questoes";
import { resumoGeral } from "./resumo-geral";

const ESPERA_NOVA_TENTATIVA_MS = 10 * 60_000;

type Estado = { porDia: Map<string, Promise<void>>; ultimaTentativa: Map<string, number> };
type AmbienteGlobal = typeof globalThis & { __yokaSimulado?: Estado };

function estado(): Estado {
  const global = globalThis as AmbienteGlobal;
  return global.__yokaSimulado ??= { porDia: new Map(), ultimaTentativa: new Map() };
}

export function simuladoDoDia(preparo: Readonly<Preparo>, dia: string): SimuladoDoDia | null {
  return preparo.simulados.find((simulado) => simulado.dia === dia) ?? null;
}

export function gerandoAgora(dia: string): boolean {
  return estado().porDia.has(dia);
}

function faltaAlgo(simulado: SimuladoDoDia | null): boolean {
  return !simulado || simulado.provas.length < TAMANHOS.length || simulado.provas.some((prova) => prova.status !== "pronta") || !simulado.redacao;
}

const temaRedacaoSchema = z.object({ titulo: z.string().min(10), textos: z.array(z.string()).min(1) });

export type Geradores = {
  pedirBloco?: PedirBloco;
  pedirTema?: () => Promise<TemaRedacao>;
};

function geradoresPadrao(diario: DiarioArquivo): Required<Geradores> {
  const registrar = (uso: Parameters<typeof detalheDeUso>[0]) => diario.registrarLog("modelo", detalheDeUso(uso));
  return {
    pedirBloco: (usuario) => pedirJson("simulado", PROMPT_SIMULADO, usuario, blocoSimuladoSchema, { prioridade: -1, registrar }),
    pedirTema: async () => {
      const tema = await pedirJson("redacao", PROMPT_TEMA_REDACAO, "<pedido>Tema de redação do dia.</pedido>", temaRedacaoSchema, { prioridade: -1, registrar });
      return {
        titulo: tema.titulo.replace(/\s+/g, " ").trim().slice(0, 200),
        textos: tema.textos.map((texto) => texto.replace(/\s+/g, " ").trim().slice(0, 900)).filter(Boolean).slice(0, 4),
      };
    },
  };
}

function novoId(dia: string, tamanho: number): string {
  return `s${dia.replaceAll("-", "")}-${tamanho}-${crypto.randomUUID().slice(0, 6)}`;
}

function comSimulado(preparo: Preparo, simulado: SimuladoDoDia): Preparo {
  const outros = preparo.simulados.filter((item) => item.dia !== simulado.dia);
  return { ...preparo, simulados: [simulado, ...outros].sort((a, b) => (a.dia < b.dia ? 1 : -1)).slice(0, LIMITES.simulados) };
}

async function mudarSimulado(diario: DiarioArquivo, dia: string, mudar: (simulado: SimuladoDoDia) => SimuladoDoDia) {
  await diario.alterarPreparo((preparo) => {
    const atual = simuladoDoDia(preparo, dia);
    return { preparo: atual ? comSimulado(preparo, mudar(atual)) : preparo, valor: undefined };
  });
}

async function executar(diario: DiarioArquivo, dia: string, agora: number, forcar: boolean, geradores: Required<Geradores>) {
  const existente = simuladoDoDia(diario.preparoAtual(), dia);
  const resumo = resumoGeral(diario.entradasDoResumoGeral(agora));
  const provas: ProvaSimulado[] = TAMANHOS.map((tamanho) => {
    const prova = existente?.provas.find((item) => item.tamanho === tamanho);
    if (prova && prova.status === "pronta" && !forcar) return prova;
    return { id: novoId(dia, tamanho), tamanho, status: "gerando", itens: [] };
  });
  const redacao = forcar ? null : existente?.redacao ?? null;
  await diario.alterarPreparo((preparo) => ({
    preparo: comSimulado(preparo, { dia, geradoEm: new Date(agora).toISOString(), provas, temas: resumo, redacao }),
    valor: undefined,
  }));

  const prontas = provas.filter((prova) => prova.status === "pronta").flatMap((prova) => prova.itens);
  const compartilhado = { resumo, chaves: new Set(prontas.map((questao) => chaveDoEnunciado(questao.stem))), usados: prontas.map((questao) => questao.stem) };
  const resultado: string[] = [];
  await Promise.all([
    ...provas.filter((prova) => prova.status === "gerando").map(async (prova) => {
      try {
        const itens = await gerarProva(prova.tamanho, dia, prova.id, geradores.pedirBloco, compartilhado);
        await mudarSimulado(diario, dia, (simulado) => ({
          ...simulado,
          provas: simulado.provas.map((item) => (item.id === prova.id ? { ...item, status: "pronta", itens } : item)),
        }));
        resultado.push(`${prova.tamanho} ok`);
      } catch (erro) {
        await mudarSimulado(diario, dia, (simulado) => ({
          ...simulado,
          provas: simulado.provas.map((item) => (item.id === prova.id ? { ...item, status: "falhou" } : item)),
        })).catch(() => {});
        resultado.push(`${prova.tamanho} falhou${erro instanceof SemModelo ? " (sem chave)" : ""}`);
      }
    }),
    (async () => {
      if (redacao) return;
      try {
        const tema = await geradores.pedirTema();
        await mudarSimulado(diario, dia, (simulado) => ({ ...simulado, redacao: tema }));
        resultado.push("redação ok");
      } catch {
        resultado.push("redação falhou");
      }
    })(),
  ]);
  diario.registrarLog("simulado", `${dia}: ${resultado.sort().join(", ")} · ${resumo.length} temas no resumo`);
}

export function gerarSimuladoDoDia(
  diario: DiarioArquivo,
  opcoes: { agora?: number; forcar?: boolean } & Geradores = {},
): Promise<void> {
  const agora = opcoes.agora ?? Date.now();
  const dia = diaEmSaoPaulo(agora);
  const atual = estado();
  const andamento = atual.porDia.get(dia);
  if (andamento) return andamento;
  if (!opcoes.forcar && !faltaAlgo(simuladoDoDia(diario.preparoAtual(), dia))) return Promise.resolve();
  atual.ultimaTentativa.set(dia, agora);
  const geradores = { ...geradoresPadrao(diario), ...Object.fromEntries(Object.entries({ pedirBloco: opcoes.pedirBloco, pedirTema: opcoes.pedirTema }).filter(([, valor]) => valor)) } as Required<Geradores>;
  const promessa = executar(diario, dia, agora, Boolean(opcoes.forcar), geradores)
    .catch(() => {
      diario.registrarLog("simulado", `${dia}: não consegui gravar o simulado`);
    })
    .finally(() => {
      atual.porDia.delete(dia);
    });
  atual.porDia.set(dia, promessa);
  return promessa;
}

export function garantirSimuladoDeHoje(diario: DiarioArquivo, agora = Date.now()): void {
  const dia = diaEmSaoPaulo(agora);
  const simulado = simuladoDoDia(diario.preparoAtual(), dia);
  if (!faltaAlgo(simulado) || gerandoAgora(dia)) return;
  const ultima = estado().ultimaTentativa.get(dia);
  if (simulado && ultima && agora - ultima < ESPERA_NOVA_TENTATIVA_MS) return;
  void gerarSimuladoDoDia(diario, { agora });
}

export function esquecerSimulado() {
  const atual = estado();
  atual.porDia.clear();
  atual.ultimaTentativa.clear();
}
