import type { NoMapa } from "@/lib/tutor/types";

export type NoPosicionado = {
  id: string;
  title: string;
  mastery: NoMapa["mastery"];
  manual: boolean;
  x: number;
  y: number;
  largura: number;
  profundidade: number;
  // -1 à esquerda da raiz, 1 à direita, 0 na raiz.
  lado: -1 | 0 | 1;
  // O centro criado quando o mapa tem mais de uma raiz. Não é um nó do aluno.
  virtual: boolean;
};

export type Aresta = { de: string; para: string };

export const ALTURA_NO = 38;
const COLUNA = 250;
const LINHA = 58;
export const CENTRO_VIRTUAL = "__centro";

export function larguraNo(titulo: string): number {
  const texto = titulo.length > 28 ? 28 : titulo.length;
  return Math.round(Math.min(240, 40 + texto * 7.4));
}

// Pai que leva de volta a si mesmo vira raiz, para o mapa nunca girar em falso.
function semCiclo(nos: NoMapa[]): Map<string, string | null> {
  const ids = new Set(nos.map((no) => no.id));
  const pai = new Map(nos.map((no) => [no.id, no.parentId && ids.has(no.parentId) ? no.parentId : null]));
  for (const no of nos) {
    const vistos = new Set<string>([no.id]);
    let atual = pai.get(no.id) ?? null;
    while (atual) {
      if (vistos.has(atual)) {
        pai.set(no.id, null);
        break;
      }
      vistos.add(atual);
      atual = pai.get(atual) ?? null;
    }
  }
  return pai;
}

// Mapa mental clássico: raiz no meio, ramos abrindo para a direita e para a esquerda,
// cada camada numa coluna e os filhos empilhados sem se sobrepor.
export function montarMapa(nos: NoMapa[], titulo: string): { nos: NoPosicionado[]; arestas: Aresta[] } {
  if (nos.length === 0) return { nos: [], arestas: [] };
  const pai = semCiclo(nos);
  const porId = new Map(nos.map((no) => [no.id, no]));
  const filhos = new Map<string, string[]>();
  const raizes: string[] = [];
  for (const no of nos) {
    const p = pai.get(no.id) ?? null;
    if (p) filhos.set(p, [...(filhos.get(p) ?? []), no.id]);
    else raizes.push(no.id);
  }

  const virtual = raizes.length > 1;
  let centro = virtual ? CENTRO_VIRTUAL : raizes[0]!;
  if (virtual) {
    // Dados antigos ou vindos do modelo podem usar o id reservado.
    // O centro do desenho precisa de um id que não pertença à árvore.
    while (porId.has(centro)) centro += "_";
    filhos.set(centro, raizes);
  }

  const folhas = new Map<string, number>();
  function contar(id: string): number {
    const lista = filhos.get(id) ?? [];
    const total = lista.length === 0 ? 1 : lista.reduce((soma, filho) => soma + contar(filho), 0);
    folhas.set(id, total);
    return total;
  }
  contar(centro);

  // Cada ramo de primeira camada vai para o lado que tem menos folhas até ali.
  const direita: string[] = [];
  const esquerda: string[] = [];
  let pesoDireita = 0;
  let pesoEsquerda = 0;
  for (const filho of filhos.get(centro) ?? []) {
    const peso = folhas.get(filho) ?? 1;
    if (pesoDireita <= pesoEsquerda) {
      direita.push(filho);
      pesoDireita += peso;
    } else {
      esquerda.push(filho);
      pesoEsquerda += peso;
    }
  }

  const saida: NoPosicionado[] = [];
  const arestas: Aresta[] = [];

  function registrar(id: string, x: number, y: number, profundidade: number, lado: -1 | 0 | 1) {
    const no = porId.get(id);
    const title = no?.title ?? (titulo.trim() || "Estudo");
    saida.push({
      id,
      title,
      mastery: no?.mastery ?? "estudando",
      manual: Boolean(no?.manual),
      x,
      y,
      largura: larguraNo(title),
      profundidade,
      lado,
      virtual: !no,
    });
  }

  function lado(raizesDoLado: string[], sinal: -1 | 1) {
    let cursor = 0;
    const posicoes: { id: string; y: number; profundidade: number }[] = [];
    function descer(id: string, profundidade: number): number {
      const lista = filhos.get(id) ?? [];
      let y: number;
      if (lista.length === 0) {
        y = cursor;
        cursor += LINHA;
      } else {
        const ys = lista.map((filho) => {
          arestas.push({ de: id, para: filho });
          return descer(filho, profundidade + 1);
        });
        y = (ys[0]! + ys[ys.length - 1]!) / 2;
      }
      posicoes.push({ id, y, profundidade });
      return y;
    }
    for (const id of raizesDoLado) {
      arestas.push({ de: centro, para: id });
      descer(id, 1);
    }
    // Centraliza o lado na altura da raiz, que fica em y = 0.
    const meio = (cursor - LINHA) / 2;
    for (const p of posicoes) {
      registrar(p.id, sinal * p.profundidade * COLUNA, Math.round(p.y - meio), p.profundidade, sinal);
    }
  }

  registrar(centro, 0, 0, 0, 0);
  lado(direita, 1);
  lado(esquerda, -1);
  return { nos: saida, arestas };
}
