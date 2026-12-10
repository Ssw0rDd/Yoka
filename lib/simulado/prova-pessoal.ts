import type { z } from "zod";
import type { AcertoMateria, EntregaPessoal, ErroCaderno, QuestaoSimulado } from "@/lib/diario/preparo";
import { corrigirSemModelo } from "@/lib/prova/corrigir";
import type { Resposta, ResultadoQuestao } from "@/lib/tutor/types";
import { MATERIAS, exameDe, temasDe, type Area, type IdMateria, type Tema } from "@/lib/vestibular/catalogo";
import { MINIMO_POR_MATERIA, pareceCopia, sequenciaPonderada, type Incidencia } from "@/lib/livraria/referencias";
import type { ConteudoProva } from "./arquivo-prova";
import { errosDaEntrega, gabaritoDe, respostasLimpas } from "./entrega";
import { ERROS_POR_ENTREGA } from "./limites";
import { blocoSimuladoSchema, chaveDoEnunciado, conferirQuestao, type Vaga } from "./questoes";

export const TAMANHO_MIN = 10;
export const TAMANHO_MAX = 180;
export const PASSO_TAMANHO = 5;
export const BLOCO = 5;
export const PARALELO = 3;
const PASSES_EXTRAS = 3;
export const MINIMO_PRONTA = 0.8;
export const MINIMO_PARA_FAZER = 5;
export { ERROS_POR_ENTREGA };

export type PedirBloco = (usuario: string) => Promise<z.infer<typeof blocoSimuladoSchema>>;

const ORDEM_AREAS: Area[] = ["linguagens", "humanas", "natureza", "matematica"];
const PESO: Partial<Record<IdMateria, number>> = {
  portugues: 4, literatura: 2, ingles: 1.5, espanhol: 1.5, artes: 1,
  historia: 3, geografia: 3, filosofia: 1.5, sociologia: 1.5,
  fisica: 3, quimica: 3, biologia: 3, matematica: 4,
};

export function repartir(n: number, pesos: number[]): number[] {
  const soma = pesos.reduce((total, peso) => total + peso, 0);
  if (!pesos.length || soma <= 0) return pesos.map(() => 0);
  const brutos = pesos.map((peso) => (n * peso) / soma);
  const partes = brutos.map(Math.floor);
  let resto = n - partes.reduce((total, parte) => total + parte, 0);
  const ordem = brutos.map((bruto, i) => ({ i, sobra: bruto - Math.floor(bruto) })).sort((a, b) => b.sobra - a.sobra || a.i - b.i);
  for (const { i } of ordem) {
    if (resto <= 0) break;
    partes[i] = partes[i]! + 1;
    resto -= 1;
  }
  return partes;
}

function temasEmOrdem(exameId: string, materia: IdMateria): Tema[] {
  const exame = exameDe(exameId);
  const temas = exame ? temasDe(exame, materia) : MATERIAS[materia].temas;
  return [...temas].sort((a, b) => (a.incidencia === "alta" ? 0 : 1) - (b.incidencia === "alta" ? 0 : 1));
}

export function vagasDaProvaPessoal(exameId: string, materias: readonly IdMateria[], tamanho: number, estilo: string, incidencia: Incidencia | null = null): Vaga[] {
  const escolhidas = [...new Set(materias)].filter((materia) => materia !== "redacao" && MATERIAS[materia]);
  if (incidencia) {
    const real = vagasPelaIncidencia(exameId, escolhidas, tamanho, estilo, incidencia);
    if (real) return real;
  }
  const areas = ORDEM_AREAS.filter((area) => escolhidas.some((materia) => MATERIAS[materia].area === area));
  const porArea = repartir(tamanho, areas.map(() => 1));
  const vagas: Vaga[] = [];
  areas.forEach((area, i) => {
    const daArea = escolhidas.filter((materia) => MATERIAS[materia].area === area);
    const base = porArea[i]! >= daArea.length ? 1 : 0;
    const quantas = repartir(porArea[i]! - base * daArea.length, daArea.map((materia) => PESO[materia] ?? 2)).map((n) => n + base);
    daArea.forEach((materia, j) => {
      const temas = temasEmOrdem(exameId, materia);
      for (let k = 0; k < quantas[j]!; k += 1) {
        const tema = temas.length ? temas[k % temas.length]!.nome : "";
        vagas.push({ materia, estilo: estilo.slice(0, 20), ...(tema ? { tema } : {}) });
      }
    });
  });
  return vagas;
}

function vagasPelaIncidencia(exameId: string, escolhidas: IdMateria[], tamanho: number, estilo: string, incidencia: Incidencia): Vaga[] | null {
  const contagem = (materia: IdMateria) => incidencia.materias.find((item) => item.materia === materia)?.n ?? 0;
  if (!escolhidas.some((materia) => contagem(materia) > 0)) return null;
  const ordem = [...escolhidas].sort((a, b) => ORDEM_AREAS.indexOf(MATERIAS[a].area) - ORDEM_AREAS.indexOf(MATERIAS[b].area));
  const base = tamanho >= ordem.length ? 1 : 0;
  const quantas = repartir(tamanho - base * ordem.length, ordem.map((materia) => Math.max(contagem(materia), 1))).map((n) => n + base);
  return ordem.flatMap((materia, j) => {
    const reais = incidencia.temas[materia] ?? [];
    const somaReal = reais.reduce((soma, item) => soma + item.n, 0);
    const temas = somaReal >= MINIMO_POR_MATERIA
      ? sequenciaPonderada(reais, quantas[j]!)
      : Array.from({ length: quantas[j]! }, (_, k) => {
          const doCatalogo = temasEmOrdem(exameId, materia);
          return doCatalogo.length ? doCatalogo[k % doCatalogo.length]!.nome : "";
        });
    return temas.map((tema) => ({ materia, estilo: estilo.slice(0, 20), ...(tema ? { tema } : {}) }));
  });
}

export function alvoDaProva(exameId: string, nomeLivre?: string): string {
  const exame = exameDe(exameId);
  if (!exame || exame.id === "outro") {
    return `${nomeLivre || "Concurso"}. ${exameDe("outro")?.estilo ?? "Prova objetiva de cinco alternativas."}`;
  }
  return `${exame.sigla}: ${exame.nome}. Banca: ${exame.banca}. ${exame.estilo}`;
}

const semMarcas = (texto: string) => texto.replace(/[<>]/g, " ").replace(/\s+/g, " ").trim();

export function pedidoDoBlocoPessoal(vagas: Vaga[], alvo: string, foco: string, usados: string[], referencias = ""): string {
  const linhas = vagas.map((vaga, i) =>
    `${i + 1}. ${vaga.tema ? `tema "${semMarcas(vaga.tema)}" · ` : ""}materia "${vaga.materia}" (${MATERIAS[vaga.materia].nome}), estilo ${vaga.estilo}`);
  const ja = usados.slice(-40).map((stem) => `- ${stem.slice(0, 90)}`).join("\n");
  return [
    `<prova_alvo>${semMarcas(alvo)}</prova_alvo>`,
    foco ? `<foco>${semMarcas(foco)}</foco>` : "",
    referencias,
    `<vagas>\n${linhas.join("\n")}\n</vagas>`,
    `<ja_usados>\n${ja}\n</ja_usados>`,
  ].filter(Boolean).join("\n");
}

export async function gerarProvaPessoal(opcoes: {
  provaId: string;
  conteudo: ConteudoProva;
  alvo: string;
  foco: string;
  pedir: PedirBloco;
  salvar: (conteudo: ConteudoProva) => Promise<void>;
  sinal?: AbortSignal;
  referencias?: (vagas: Vaga[], bloco: number) => { texto: string; stems: string[] };
}): Promise<ConteudoProva> {
  const { provaId, conteudo, alvo, foco, pedir, salvar, sinal, referencias } = opcoes;
  let blocosPedidos = 0;
  const itens = [...conteudo.itens];
  while (itens.length < conteudo.vagas.length) itens.push(null);
  const chaves = new Set(itens.flatMap((questao) => (questao ? [chaveDoEnunciado(questao.stem)] : [])));
  const usados = itens.flatMap((questao) => (questao ? [questao.stem] : []));
  let fila = Promise.resolve();
  const gravar = () => {
    const copia: ConteudoProva = { ...conteudo, itens: [...itens] };
    fila = fila.then(() => salvar(copia)).catch(() => {});
    return fila;
  };

  const bloco = async (indices: number[]) => {
    if (sinal?.aborted) return;
    let resposta;
    const vagasDoBloco = indices.map((i) => conteudo.vagas[i]!);
    const extra = referencias?.(vagasDoBloco, blocosPedidos++) ?? { texto: "", stems: [] };
    try {
      resposta = await pedir(pedidoDoBlocoPessoal(vagasDoBloco, alvo, foco, usados, extra.texto));
    } catch {
      return;
    }
    if (sinal?.aborted) return;
    resposta.items.slice(0, indices.length).forEach((bruto, posicao) => {
      const indice = indices[posicao]!;
      if (itens[indice]) return;
      const vaga = conteudo.vagas[indice]!;
      const questao = conferirQuestao(bruto, vaga, `${provaId}-q${indice + 1}`);
      if (!questao || pareceCopia(questao.stem, extra.stems)) return;
      const chave = chaveDoEnunciado(questao.stem);
      if (chaves.has(chave)) return;
      chaves.add(chave);
      usados.push(questao.stem);
      itens[indice] = { ...questao, estilo: vaga.estilo };
    });
    await gravar();
  };

  const rodar = async (faltam: number[]) => {
    const blocos: number[][] = [];
    for (let i = 0; i < faltam.length; i += BLOCO) blocos.push(faltam.slice(i, i + BLOCO));
    let proximo = 0;
    const trabalhador = async () => {
      while (proximo < blocos.length && !sinal?.aborted) {
        const atual = blocos[proximo]!;
        proximo += 1;
        await bloco(atual);
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALELO, blocos.length) }, trabalhador));
  };

  const faltando = () => itens.flatMap((questao, i) => (questao ? [] : [i]));
  await rodar(faltando());
  for (let passe = 0; passe < PASSES_EXTRAS && !sinal?.aborted; passe += 1) {
    const antes = faltando();
    if (!antes.length) break;
    await rodar(antes);
    if (faltando().length === antes.length) break;
  }
  await fila;
  return { ...conteudo, itens };
}

export function prontasDe(conteudo: ConteudoProva): QuestaoSimulado[] {
  return conteudo.itens.filter((questao): questao is QuestaoSimulado => questao !== null);
}

export function fechouPronta(conteudo: ConteudoProva): boolean {
  return conteudo.vagas.length > 0 && prontasDe(conteudo).length >= Math.ceil(conteudo.vagas.length * MINIMO_PRONTA);
}

export type CorrecaoPessoal = {
  respostas: Resposta[];
  resultados: ResultadoQuestao[];
  entrega: EntregaPessoal;
  erros: ErroCaderno[];
};

export function corrigirProvaPessoal(itens: QuestaoSimulado[], brutas: Resposta[], segundos: number | null, agora = Date.now()): CorrecaoPessoal {
  const respostas = respostasLimpas({ itens }, brutas);
  const { resultados } = corrigirSemModelo(gabaritoDe(itens), respostas);
  const porId = new Map(resultados.map((resultado) => [resultado.id, resultado]));
  const status = itens.map((questao) => ({ id: questao.id, materia: questao.materia, tema: questao.tema, status: porId.get(questao.id)?.status ?? "branco" as const }));
  const materias = new Map<string, AcertoMateria>();
  for (const item of status) {
    const atual = materias.get(item.materia) ?? { materia: item.materia, acertos: 0, total: 0 };
    atual.total += 1;
    if (item.status === "certa") atual.acertos += 1;
    materias.set(item.materia, atual);
  }
  const todos = errosDaEntrega({ itens }, { respostas, itens: status }, agora);
  const marcou = new Set(respostas.map((resposta) => resposta.id));
  const erros = [...todos.filter((erro) => marcou.has(erro.questao.id)), ...todos.filter((erro) => !marcou.has(erro.questao.id))].slice(0, ERROS_POR_ENTREGA);
  return {
    respostas,
    resultados,
    erros,
    entrega: {
      acertos: status.filter((item) => item.status === "certa").length,
      total: itens.length,
      segundos: segundos !== null && Number.isFinite(segundos) ? Math.max(0, Math.min(12 * 3600, Math.round(segundos))) : null,
      entregueEm: new Date(agora).toISOString(),
      porMateria: [...materias.values()],
    },
  };
}
