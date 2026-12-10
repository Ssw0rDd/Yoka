import { corrigirSemModelo } from "@/lib/prova/corrigir";
import type { AcertoMateria, EntregaSimulado, ErroCaderno, ProvaSimulado, QuestaoSimulado } from "@/lib/diario/preparo";
import type { Resposta } from "@/lib/tutor/types";
import { MATERIAS, ehMateria } from "@/lib/vestibular/catalogo";

export function gabaritoDe(questoes: QuestaoSimulado[]) {
  return questoes.map((questao) => ({
    id: questao.id, kind: "multipla" as const, stem: questao.stem, choices: questao.choices, answer: questao.answer, why: questao.why,
  }));
}

export function respostasLimpas(prova: Pick<ProvaSimulado, "itens">, brutas: Resposta[]): Resposta[] {
  const ids = new Set(prova.itens.map((questao) => questao.id));
  const vistas = new Set<string>();
  const saida: Resposta[] = [];
  for (const resposta of brutas) {
    const key = (resposta.key ?? "").trim().toUpperCase();
    if (!ids.has(resposta.id) || vistas.has(resposta.id) || !/^[A-E]$/.test(key)) continue;
    vistas.add(resposta.id);
    saida.push({ id: resposta.id, key });
  }
  return saida;
}

export function corrigirEntrega(
  prova: ProvaSimulado,
  dia: string,
  brutas: Resposta[],
  segundos: number | null,
  agora = Date.now(),
): EntregaSimulado {
  const respostas = respostasLimpas(prova, brutas);
  const { resultados } = corrigirSemModelo(gabaritoDe(prova.itens), respostas);
  const porId = new Map(resultados.map((resultado) => [resultado.id, resultado]));
  const itens = prova.itens.map((questao) => ({
    id: questao.id, materia: questao.materia, tema: questao.tema, status: porId.get(questao.id)?.status ?? "branco",
  }));
  return {
    provaId: prova.id,
    dia,
    tamanho: prova.tamanho,
    respostas,
    resultados,
    itens,
    acertos: itens.filter((item) => item.status === "certa").length,
    total: prova.itens.length,
    segundos: segundos !== null && Number.isFinite(segundos) ? Math.max(0, Math.min(6 * 3600, Math.round(segundos))) : null,
    entregueEm: new Date(agora).toISOString(),
  };
}

export function errosDaEntrega(prova: Pick<ProvaSimulado, "itens">, entrega: Pick<EntregaSimulado, "respostas" | "itens">, agora = Date.now()): ErroCaderno[] {
  const marcadas = new Map(entrega.respostas.map((resposta) => [resposta.id, resposta.key ?? ""]));
  const em = new Date(agora).toISOString();
  return prova.itens
    .filter((questao) => entrega.itens.find((item) => item.id === questao.id)?.status !== "certa")
    .map((questao) => ({ id: `erro-${questao.id}`, questao, marcada: marcadas.get(questao.id) ?? "", estado: "pendente" as const, em }));
}

export function percentilDa(provaId: string, acertos: number, entregas: Record<string, EntregaSimulado[]>): { percentil: number | null; pessoas: number } {
  const outros: number[] = [];
  for (const lista of Object.values(entregas)) {
    const entrega = lista.find((item) => item.provaId === provaId);
    if (entrega) outros.push(entrega.acertos);
  }
  const n = outros.length - 1;
  if (n < 1) return { percentil: null, pessoas: Math.max(0, n) };
  const abaixo = outros.filter((valor) => valor < acertos).length;
  const empates = outros.filter((valor) => valor === acertos).length - 1;
  return { percentil: Math.round(((abaixo + Math.max(0, empates) / 2) / n) * 100), pessoas: n };
}

export type DesempenhoMateria = { materia: string; nome: string; cor: string; acertos: number; total: number; pct: number };
export type Desempenho = {
  provas: number;
  questoes: number;
  pct: number | null;
  materias: DesempenhoMateria[];
  temasFracos: { tema: string; materia: string; erros: number }[];
};
export type ProvaSemTema = { dia: string; porMateria: AcertoMateria[] };

export function desempenhoDe(entregas: EntregaSimulado[], desde?: string, outras: ProvaSemTema[] = []): Desempenho {
  const lista = desde ? entregas.filter((entrega) => entrega.dia >= desde) : entregas;
  const extras = desde ? outras.filter((prova) => prova.dia >= desde) : outras;
  const porMateria = new Map<string, { acertos: number; total: number }>();
  const porTema = new Map<string, { tema: string; materia: string; erros: number }>();
  let acertos = 0;
  let total = 0;
  for (const prova of extras) {
    for (const item of prova.porMateria) {
      const atual = porMateria.get(item.materia) ?? { acertos: 0, total: 0 };
      atual.acertos += item.acertos;
      atual.total += item.total;
      acertos += item.acertos;
      total += item.total;
      porMateria.set(item.materia, atual);
    }
  }
  for (const entrega of lista) {
    for (const item of entrega.itens) {
      const atual = porMateria.get(item.materia) ?? { acertos: 0, total: 0 };
      atual.total += 1;
      total += 1;
      if (item.status === "certa") {
        atual.acertos += 1;
        acertos += 1;
      } else {
        const chave = `${item.materia}:${item.tema.toLowerCase()}`;
        const tema = porTema.get(chave) ?? { tema: item.tema, materia: item.materia, erros: 0 };
        tema.erros += 1;
        porTema.set(chave, tema);
      }
      porMateria.set(item.materia, atual);
    }
  }
  const materias = [...porMateria.entries()]
    .filter(([materia, valor]) => ehMateria(materia) && valor.total > 0)
    .map(([materia, valor]) => {
      const info = MATERIAS[materia as keyof typeof MATERIAS];
      return { materia, nome: info.nome, cor: info.cor, ...valor, pct: Math.round((valor.acertos / valor.total) * 100) };
    })
    .sort((a, b) => a.pct - b.pct || b.total - a.total);
  return {
    provas: lista.length + extras.length,
    questoes: total,
    pct: total ? Math.round((acertos / total) * 100) : null,
    materias,
    temasFracos: [...porTema.values()].filter((tema) => tema.erros >= 1).sort((a, b) => b.erros - a.erros).slice(0, 5),
  };
}
