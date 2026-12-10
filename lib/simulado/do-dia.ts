import type { DiarioArquivo } from "@/lib/diario/arquivo";
import { LIMITES, TAMANHOS, type Preparo, type ProvaSimulado, type SimuladoDoDia, type TamanhoSimulado } from "@/lib/diario/preparo";
import { detalheDeUso } from "@/lib/admin/log";
import { diaEmSaoPaulo } from "@/lib/planos/planos";
import { pedirJson, SemModelo } from "@/lib/preparo/modelo";
import { PROMPT_SIMULADO } from "@/lib/preparo/prompts";
import { garantirTemaDaSemana } from "@/lib/redacao/tema-semana";
import { gerarProva, type PedirBloco } from "./gerar";
import { carregarAcervos, exameDoEstilo, referenciasPara, type AcervoCarregado } from "@/lib/livraria/incidencia";
import { blocoSimuladoSchema, chaveDoEnunciado, vagasDaProva, type Vaga } from "./questoes";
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
  return !simulado || simulado.provas.length < TAMANHOS.length || simulado.provas.some((prova) => prova.status !== "pronta");
}

export type Geradores = {
  pedirBloco?: PedirBloco;
};

function geradoresPadrao(diario: DiarioArquivo): Required<Geradores> {
  const registrar = (uso: Parameters<typeof detalheDeUso>[0]) => diario.registrarLog("modelo", detalheDeUso(uso));
  return {
    pedirBloco: (usuario) => pedirJson("simulado", PROMPT_SIMULADO, usuario, blocoSimuladoSchema, { prioridade: -1, registrar }),
  };
}

async function referenciasDoDia(dia: string, tamanhos: TamanhoSimulado[]): Promise<((vagas: Vaga[], bloco: number) => { texto: string; stems: string[] }) | undefined> {
  const estilos = tamanhos.flatMap((tamanho) => vagasDaProva(tamanho, dia).map((vaga) => vaga.estilo));
  const exames = [...new Set(estilos.map(exameDoEstilo).filter((exame): exame is string => Boolean(exame)))];
  if (!exames.length) return undefined;
  const acervos = await carregarAcervos(exames).catch(() => new Map<string, AcervoCarregado>());
  const comDados = new Set([...acervos.entries()].filter(([, acervo]) => acervo.exemplos.length || acervo.edital).map(([exame]) => exame));
  if (!comDados.size) return undefined;
  return (vagas, bloco) => {
    const contagem = new Map<string, number>();
    for (const vaga of vagas) {
      const exame = exameDoEstilo(vaga.estilo);
      if (exame && comDados.has(exame)) contagem.set(exame, (contagem.get(exame) ?? 0) + 1);
    }
    const exame = [...contagem.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (!exame) return { texto: "", stems: [] };
    return referenciasPara(acervos.get(exame) ?? null, vagas.filter((vaga) => exameDoEstilo(vaga.estilo) === exame), bloco);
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
  await diario.alterarPreparo((preparo) => ({
    preparo: comSimulado(preparo, { dia, geradoEm: new Date(agora).toISOString(), provas, temas: resumo }),
    valor: undefined,
  }));

  const prontas = provas.filter((prova) => prova.status === "pronta").flatMap((prova) => prova.itens);
  const referencias = await referenciasDoDia(dia, provas.filter((prova) => prova.status === "gerando").map((prova) => prova.tamanho));
  const compartilhado = { resumo, chaves: new Set(prontas.map((questao) => chaveDoEnunciado(questao.stem))), usados: prontas.map((questao) => questao.stem), referencias };
  const resultado: string[] = [];
  await Promise.all(provas.filter((prova) => prova.status === "gerando").map(async (prova) => {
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
  }));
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
  const geradores: Required<Geradores> = { pedirBloco: opcoes.pedirBloco ?? geradoresPadrao(diario).pedirBloco };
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
  void garantirTemaDaSemana(diario, agora);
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
