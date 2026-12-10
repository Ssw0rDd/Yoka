import { detalheDeUso } from "@/lib/admin/log";
import { diarioAtual } from "@/lib/diario/arquivo";
import { carregarAcervoDoExame, referenciasPara } from "@/lib/livraria/incidencia";
import type { ProvaPessoal } from "@/lib/diario/preparo";
import { comProvaPessoal } from "@/lib/preparo/pessoa";
import { pedirJson } from "@/lib/preparo/modelo";
import { PROMPT_PROVA_PESSOAL } from "@/lib/preparo/prompts";
import { apagarConteudo, apagarProvasDoUsuario, gravarConteudo, lerConteudo } from "./arquivo-prova";
import { alvoDaProva, fechouPronta, gerarProvaPessoal, prontasDe } from "./prova-pessoal";
import { blocoSimuladoSchema } from "./questoes";

type Execucao = { controle: AbortController; prontas: number; userId: string };
const global = globalThis as typeof globalThis & { __yokaProvasPessoais?: Map<string, Execucao> };
const execucoes = () => (global.__yokaProvasPessoais ??= new Map());

export type StatusPublico = ProvaPessoal["status"] | "parada";

export function gerandoAgora(provaId: string): boolean {
  return execucoes().has(provaId);
}

export function pararGeracao(provaId: string): boolean {
  const execucao = execucoes().get(provaId);
  execucao?.controle.abort();
  return Boolean(execucao);
}

export function gerandoDaPessoa(userId: string): number {
  return [...execucoes().values()].filter((execucao) => execucao.userId === userId).length;
}

export function pararGeracoesDe(userId: string): number {
  let paradas = 0;
  for (const execucao of execucoes().values()) {
    if (execucao.userId !== userId) continue;
    execucao.controle.abort();
    paradas += 1;
  }
  return paradas;
}

async function existe(userId: string, provaId: string): Promise<boolean> {
  const diario = await diarioAtual();
  return (diario.preparoAtual().provasPessoais[userId] ?? []).some((item) => item.id === provaId);
}

async function limparSeSumiu(userId: string, provaId: string) {
  if (await existe(userId, provaId)) return;
  await apagarConteudo(userId, provaId);
  const diario = await diarioAtual();
  if (!(diario.preparoAtual().provasPessoais[userId] ?? []).length) await apagarProvasDoUsuario(userId);
}

export function provaPublica(prova: ProvaPessoal) {
  const execucao = execucoes().get(prova.id);
  const status: StatusPublico = prova.status === "gerando" && !execucao ? "parada" : prova.status;
  return { ...prova, status, prontas: execucao ? Math.max(prova.prontas, execucao.prontas) : prova.prontas };
}
export type ProvaPessoalPublica = ReturnType<typeof provaPublica>;

async function marcar(userId: string, provaId: string, mudar: (prova: ProvaPessoal) => ProvaPessoal) {
  const diario = await diarioAtual();
  await diario.alterarPreparo((atual) => ({ preparo: comProvaPessoal(atual, userId, provaId, mudar).preparo, valor: undefined }));
}

export function iniciarGeracao(userId: string, provaId: string, opcoes: { devolverSeVazia?: boolean } = {}): boolean {
  if (gerandoAgora(provaId)) return false;
  const execucao: Execucao = { controle: new AbortController(), prontas: 0, userId };
  execucoes().set(provaId, execucao);
  void (async () => {
    try {
      const diario = await diarioAtual();
      const prova = (diario.preparoAtual().provasPessoais[userId] ?? []).find((item) => item.id === provaId);
      const conteudo = prova ? await lerConteudo(userId, provaId) : null;
      if (!prova || !conteudo) return;
      execucao.prontas = prontasDe(conteudo).length;
      if (prova.status !== "gerando") await marcar(userId, provaId, (atual) => ({ ...atual, status: "gerando", atualizadaEm: new Date().toISOString() }));
      const prioridade = diario.planoDe(userId).prioridade;
      const acervo = prova.exame === "outro" ? null : await carregarAcervoDoExame(prova.exame);
      const final = await gerarProvaPessoal({
        referencias: acervo ? (vagas, bloco) => referenciasPara(acervo, vagas, bloco) : undefined,
        provaId,
        conteudo,
        alvo: alvoDaProva(prova.exame, prova.nomeLivre),
        foco: prova.foco,
        sinal: execucao.controle.signal,
        pedir: (usuario) => pedirJson("simulado", PROMPT_PROVA_PESSOAL, usuario, blocoSimuladoSchema, {
          prioridade,
          signal: execucao.controle.signal,
          registrar: (uso) => diario.registrarLog("modelo", detalheDeUso(uso), userId),
        }),
        salvar: async (parcial) => {
          if (!(await existe(userId, provaId))) {
            execucao.controle.abort();
            return;
          }
          await gravarConteudo(userId, provaId, parcial);
          execucao.prontas = prontasDe(parcial).length;
        },
      });
      if (!(await existe(userId, provaId))) return;
      await gravarConteudo(userId, provaId, final);
      const prontas = prontasDe(final).length;
      const parou = execucao.controle.signal.aborted;
      await marcar(userId, provaId, (atual) => ({
        ...atual,
        prontas,
        status: parou ? "gerando" : fechouPronta(final) ? "pronta" : "falhou",
        atualizadaEm: new Date().toISOString(),
      }));
      if (!parou && prontas === 0 && opcoes.devolverSeVazia) (await diarioAtual()).devolverPergunta(userId);
    } catch {
      await marcar(userId, provaId, (atual) => ({ ...atual, status: "falhou", atualizadaEm: new Date().toISOString() })).catch(() => {});
    } finally {
      await limparSeSumiu(userId, provaId).catch(() => {});
      execucoes().delete(provaId);
    }
  })();
  return true;
}

export async function esperarGeracao(provaId: string, limiteMs = 10_000): Promise<void> {
  const inicio = Date.now();
  while (gerandoAgora(provaId) && Date.now() - inicio < limiteMs) await new Promise((fim) => setTimeout(fim, 10));
}
