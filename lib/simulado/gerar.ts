import type { z } from "zod";
import type { QuestaoSimulado, TamanhoSimulado, TemaResumo } from "@/lib/diario/preparo";
import { pareceCopia } from "@/lib/livraria/referencias";
import { MATERIAS } from "@/lib/vestibular/catalogo";
import { blocoSimuladoSchema, chaveDoEnunciado, conferirQuestao, vagasDaProva, type Vaga } from "./questoes";

export const TAMANHO_BLOCO = 5;
const TENTATIVAS_EXTRAS = 3;
const PARALELO = 2;

export type PedirBloco = (usuario: string) => Promise<z.infer<typeof blocoSimuladoSchema>>;

export function pedidoDoBloco(vagas: Vaga[], resumo: TemaResumo[], usados: string[], referencias = ""): string {
  const linhas = vagas.map((vaga, i) => `${i + 1}. materia "${vaga.materia}" (${MATERIAS[vaga.materia].nome}), estilo ${vaga.estilo}`);
  const temas = resumo.length ? resumo.map((item) => item.tema).join("; ") : "(ainda sem resumo: escolha temas que costumam cair)";
  const ja = usados.slice(-40).map((stem) => `- ${stem.slice(0, 90)}`).join("\n");
  return `${referencias ? `${referencias}\n` : ""}<vagas>\n${linhas.join("\n")}\n</vagas>\n<resumo_geral>${temas}</resumo_geral>\n<ja_usados>\n${ja}\n</ja_usados>`;
}

export async function gerarProva(
  tamanho: TamanhoSimulado,
  dia: string,
  provaId: string,
  pedir: PedirBloco,
  compartilhado: {
    resumo: TemaResumo[];
    chaves: Set<string>;
    usados: string[];
    referencias?: (vagas: Vaga[], bloco: number) => { texto: string; stems: string[] };
  },
): Promise<QuestaoSimulado[]> {
  const vagas = vagasDaProva(tamanho, dia);
  const prontas: (QuestaoSimulado | null)[] = vagas.map(() => null);
  let contador = 0;
  let blocos = 0;

  const rodada = async (indices: number[]) => {
    const pedidas = indices.map((i) => vagas[i]!);
    const extra = compartilhado.referencias?.(pedidas, tamanho + blocos++) ?? { texto: "", stems: [] };
    let bloco;
    try {
      bloco = await pedir(pedidoDoBloco(pedidas, compartilhado.resumo, compartilhado.usados, extra.texto));
    } catch {
      return;
    }
    bloco.items.slice(0, indices.length).forEach((bruto, posicao) => {
      const indice = indices[posicao]!;
      const questao = conferirQuestao(bruto, vagas[indice]!, `${provaId}-${++contador}`);
      if (!questao || pareceCopia(questao.stem, extra.stems)) return;
      const chave = chaveDoEnunciado(questao.stem);
      if (compartilhado.chaves.has(chave)) return;
      compartilhado.chaves.add(chave);
      compartilhado.usados.push(questao.stem);
      prontas[indice] = questao;
    });
  };

  const lotes: number[][] = [];
  for (let inicio = 0; inicio < vagas.length; inicio += TAMANHO_BLOCO) {
    lotes.push(Array.from({ length: Math.min(TAMANHO_BLOCO, vagas.length - inicio) }, (_, i) => inicio + i));
  }
  let proximo = 0;
  const trabalhador = async () => {
    while (proximo < lotes.length) await rodada(lotes[proximo++]!);
  };
  await Promise.all(Array.from({ length: Math.min(PARALELO, lotes.length) }, trabalhador));
  for (let tentativa = 0; tentativa < TENTATIVAS_EXTRAS; tentativa += 1) {
    const faltam = prontas.flatMap((questao, i) => (questao ? [] : [i]));
    if (!faltam.length) break;
    await rodada(faltam.slice(0, TAMANHO_BLOCO));
  }
  const final = prontas.filter((questao): questao is QuestaoSimulado => questao !== null);
  if (final.length < tamanho) throw new Error(`faltaram ${tamanho - final.length} de ${tamanho} questões`);
  return final.map((questao, i) => ({ ...questao, id: `${provaId}-q${i + 1}` }));
}
