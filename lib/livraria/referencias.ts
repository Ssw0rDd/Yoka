import { EXAMES, MATERIAS, ehMateria, type IdMateria } from "@/lib/vestibular/catalogo";
import type { ConteudoAcervo, EditalExtraido, ItemAcervo, QuestaoAcervo } from "./tipos";

export const EDICOES_NA_CONTA = 6;
export const MINIMO_QUESTOES = 10;
export const MINIMO_POR_MATERIA = 5;

export type ContagemTema = { tema: string; n: number };
export type Incidencia = {
  exame: string;
  anos: number[];
  provas: number;
  questoes: number;
  materias: { materia: IdMateria; n: number }[];
  temas: Partial<Record<IdMateria, ContagemTema[]>>;
};

export type QuestaoDeExemplo = { materia: IdMateria; tema: string; stem: string; choices: { key: string; label: string }[]; origem: string };

export type AcervoCarregado = {
  exame: string;
  incidencia: Incidencia | null;
  edital: EditalExtraido | null;
  exemplos: QuestaoDeExemplo[];
};

export const chaveDeTema = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export function questoesUnicas(questoes: readonly QuestaoAcervo[]): QuestaoAcervo[] {
  const vistas = new Set<number>();
  return questoes.filter((questao) => {
    if (vistas.has(questao.numero)) return false;
    vistas.add(questao.numero);
    return true;
  });
}

export function contarIncidencia(exame: string, provas: { item: Pick<ItemAcervo, "ano">; conteudo: Pick<ConteudoAcervo, "questoes"> }[]): Incidencia | null {
  const anos = [...new Set(provas.map(({ item }) => item.ano))].sort((a, b) => b - a).slice(0, EDICOES_NA_CONTA);
  const naConta = provas.filter(({ item }) => anos.includes(item.ano));
  const porMateria = new Map<IdMateria, number>();
  const porTema = new Map<IdMateria, Map<string, { nomes: Map<string, number>; n: number }>>();
  let questoes = 0;
  for (const { conteudo } of naConta) {
    for (const questao of questoesUnicas(conteudo.questoes)) {
      if (!questao.materia) continue;
      questoes += 1;
      porMateria.set(questao.materia, (porMateria.get(questao.materia) ?? 0) + 1);
      const tema = questao.tema.trim();
      if (!tema) continue;
      const temas = porTema.get(questao.materia) ?? new Map();
      porTema.set(questao.materia, temas);
      const k = chaveDeTema(tema);
      const atual = temas.get(k) ?? { nomes: new Map<string, number>(), n: 0 };
      atual.n += 1;
      atual.nomes.set(tema, (atual.nomes.get(tema) ?? 0) + 1);
      temas.set(k, atual);
    }
  }
  if (questoes < MINIMO_QUESTOES) return null;
  const temas: Partial<Record<IdMateria, ContagemTema[]>> = {};
  for (const [materia, mapa] of porTema) {
    temas[materia] = [...mapa.values()]
      .map((item) => ({ tema: [...item.nomes.entries()].sort((a, b) => b[1] - a[1])[0]![0], n: item.n }))
      .sort((a, b) => b.n - a.n || a.tema.localeCompare(b.tema));
  }
  return {
    exame,
    anos,
    provas: naConta.length,
    questoes,
    materias: [...porMateria.entries()].map(([materia, n]) => ({ materia, n })).sort((a, b) => b.n - a.n),
    temas,
  };
}

export function sequenciaPonderada(contagens: readonly ContagemTema[], quantas: number): string[] {
  const lista = contagens.filter((item) => item.n > 0);
  if (!lista.length || quantas <= 0) return [];
  const total = lista.reduce((soma, item) => soma + item.n, 0);
  const atual = lista.map(() => 0);
  const saida: string[] = [];
  for (let k = 0; k < quantas; k += 1) {
    let melhor = 0;
    lista.forEach((item, i) => {
      atual[i] = atual[i]! + item.n;
      if (atual[i]! > atual[melhor]!) melhor = i;
    });
    atual[melhor] = atual[melhor]! - total;
    saida.push(lista[melhor]!.tema);
  }
  return saida;
}

const corte = (texto: string, teto: number) => (texto.length > teto ? `${texto.slice(0, teto - 1).trimEnd()}…` : texto);

export function referenciasPara(acervo: AcervoCarregado | null, vagas: readonly { materia: string; tema?: string }[], semente: number): { texto: string; stems: string[] } {
  if (!acervo) return { texto: "", stems: [] };
  const materias = [...new Set(vagas.map((vaga) => vaga.materia))].filter(ehMateria);
  const escolhidos: QuestaoDeExemplo[] = [];
  for (const [ordem, materia] of materias.entries()) {
    if (escolhidos.length >= 2) break;
    const daMateria = acervo.exemplos.filter((exemplo) => exemplo.materia === materia);
    if (!daMateria.length) continue;
    const temas = new Set(vagas.filter((vaga) => vaga.materia === materia && vaga.tema).map((vaga) => chaveDeTema(vaga.tema!)));
    const doTema = daMateria.filter((exemplo) => temas.has(chaveDeTema(exemplo.tema)));
    const fonte = doTema.length ? doTema : daMateria;
    escolhidos.push(fonte[(semente + ordem * 7) % fonte.length]!);
  }
  const partes: string[] = [];
  if (escolhidos.length) {
    partes.push(`<exemplos_reais>\n${escolhidos.map((exemplo) => [
      `${exemplo.origem} · ${MATERIAS[exemplo.materia].nome}${exemplo.tema ? ` · ${exemplo.tema}` : ""}`,
      corte(exemplo.stem, 900),
      ...exemplo.choices.map((opcao) => `${opcao.key}) ${corte(opcao.label, 160)}`),
    ].join("\n").replace(/[<>]/g, " ")).join("\n\n")}\n</exemplos_reais>`);
  }
  const doEdital = materias.flatMap((materia) => {
    const temas = acervo.edital?.temas[materia] ?? [];
    return temas.length ? [`${materia}: ${temas.slice(0, 30).join("; ")}`] : [];
  });
  if (doEdital.length) partes.push(`<edital>\n${doEdital.join("\n").replace(/[<>]/g, " ")}\n</edital>`);
  return { texto: partes.join("\n"), stems: escolhidos.map((exemplo) => exemplo.stem) };
}

const palavras = (texto: string) => new Set(texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().split(/[^a-z]+/).filter((palavra) => palavra.length >= 4));

export function pareceCopia(stem: string, exemplos: readonly string[]): boolean {
  const nova = palavras(stem);
  if (nova.size < 6) return false;
  return exemplos.some((exemplo) => {
    const velha = palavras(exemplo);
    const menor = Math.min(nova.size, velha.size);
    if (menor < 6) return false;
    let comuns = 0;
    for (const palavra of nova) if (velha.has(palavra)) comuns += 1;
    return comuns / menor > 0.6;
  });
}

export function linhaDeIncidencia(incidencia: Incidencia | null, materia: IdMateria): string {
  const temas = incidencia?.temas[materia] ?? [];
  const total = incidencia?.materias.find((item) => item.materia === materia)?.n ?? 0;
  if (!incidencia || total < MINIMO_POR_MATERIA || !temas.length) return "";
  const anos = incidencia.anos.length > 1 ? `${Math.min(...incidencia.anos)} a ${Math.max(...incidencia.anos)}` : String(incidencia.anos[0]);
  return `Nas provas de ${anos} do acervo da Yoka, ${total} questões foram de ${MATERIAS[materia].nome}. Mais cobrados: ${temas.slice(0, 8).map((item) => `${item.tema} (${item.n})`).join("; ")}.`;
}

export function exameDoEstilo(estilo: string): string | null {
  const alvo = estilo.trim().toLowerCase();
  if (!alvo) return null;
  return EXAMES.find((exame) => exame.id !== "outro" && (exame.sigla.toLowerCase() === alvo || exame.id === alvo))?.id ?? null;
}
