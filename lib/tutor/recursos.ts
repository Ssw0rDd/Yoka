import type { Entrada, Linha, Sessao } from "./types";

export type Recursos = { playground: boolean; figura: boolean };

const NENHUM: Recursos = { playground: false, figura: false };

const PEDE_PLAYGROUND = /\b(playground|simula\w*|interativ\w*|mexer|manipul\w*|arrast\w*|deslizante|experiment\w*)\b/;
const PEDE_FIGURA = /\b(desenh\w*|figura|diagrama|esquema|grafico|ilustr\w*|visualiz\w*)\b/;

const CONVERSA_SOLTA = /^(oi|ola|opa|e ai|bom dia|boa tarde|boa noite|obrigad[oa]|brigad[oa]|valeu|vlw|ok|okay|beleza|blz|certo|entendi|show|legal|massa|top|sim|nao|tchau|ate mais|perfeito|claro)\b/;

const PERGUNTA_DE_FATO = /^(?:e |mas )?(?:o que (?:e|foi|significa|quer dizer)|quem (?:foi|e|era|inventou|descobriu|escreveu)|quando|em que ano|onde (?:fica|nasceu|foi)|qual (?:e|foi) (?:a|o) (?:data|capital|nome|significado|definicao|autor)|defin[ae]\w*|significado de)\b/;

const MATERIA_DE_TEXTO = /\b(historia|literatura|portugues|gramatica|redacao|filosofia|sociologia|ingles|espanhol|frances|lingua|interpretacao de texto|artes?)\b/;

const JANELA_PLAYGROUND = 2;

function normal(texto: string): string {
  return texto
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function palavras(texto: string): number {
  return texto.split(" ").filter((parte) => /[\p{L}\p{N}]/u.test(parte)).length;
}

const SEGUIMENTO = /\b(nao (?:entendi|entendo|ficou claro|captei)|ficou confus\w*|(?:explica|explique|explicar)(?: isso| de novo| melhor| outra vez| de outro jeito| mais devagar| mais simples| com outras palavras)|de novo|outra vez|mais devagar|mais simples|outro exemplo|mais um exemplo|(?:com|usando|use|usa) (?:o|os|esse|esses|aquele|aqueles|mesmo|mesmos) (?:valor|valores|numero|numeros|exemplo|dados)|(?:da|na|dessa|nessa|daquela|desta|nesta) (?:questao|pratica|conta|exercicio|formula)|(?:esse|essa|este|esta|nesse|nessa|desse|dessa) (?:exemplo|conta|formula|questao|exercicio|passo|parte|resultado)|disso|daquilo|do que voce (?:falou|disse|explicou|fez)|que voce (?:fez|falou|disse|usou|explicou)|resume isso|continua|e depois)\b/;

const PUXA_ANTERIOR = /^(e|mas|por que|porque|pq|como assim|ue|serio)\b/;

export function continuaAula(recentes: Linha[], aluno: string): boolean {
  if (!ultimasDoTutor(recentes, 1).length) return false;
  const texto = normal(aluno);
  return SEGUIMENTO.test(texto) || (palavras(texto) <= 4 && PUXA_ANTERIOR.test(texto));
}

export function pedePlayground(aluno: string): boolean {
  return PEDE_PLAYGROUND.test(normal(aluno));
}

function ultimasDoTutor(recentes: Linha[], quantas: number): Linha[] {
  const saida: Linha[] = [];
  for (let indice = recentes.length - 1; indice >= 0 && saida.length < quantas; indice -= 1) {
    if (recentes[indice]?.role === "tutor") saida.push(recentes[indice]!);
  }
  return saida;
}

export function recursosDoTurno(
  sessao: Pick<Sessao, "exemplos" | "figuras" | "recent"> & Partial<Pick<Sessao, "memory">>,
  entrada: Entrada,
  aluno: string,
): Recursos {
  if (entrada.type !== "fala" && entrada.type !== "escolha") return NENHUM;
  const conta: Recursos = { playground: sessao.exemplos !== false, figura: sessao.figuras !== false };
  if (!conta.playground && !conta.figura) return NENHUM;

  const texto = normal(aluno);
  const pedePlayground = PEDE_PLAYGROUND.test(texto);
  const pedeFigura = PEDE_FIGURA.test(texto);
  const recentes = ultimasDoTutor(sessao.recent, JANELA_PLAYGROUND);
  const anterior = recentes[0];

  if (entrada.type === "fala") {
    const n = palavras(texto);
    const solta = CONVERSA_SOLTA.test(texto) && (n <= 4 || !texto.includes("?"));
    const continuacao = Boolean(anterior) && n <= 3;
    if (!pedePlayground && !pedeFigura && (solta || continuacao)) return NENHUM;
  }

  const fato = entrada.type === "fala" && PERGUNTA_DE_FATO.test(texto);
  const materiaDeTexto = MATERIA_DE_TEXTO.test(normal(sessao.memory?.subject ?? ""));
  const playgroundRecente = recentes.some((linha) => Boolean(linha.playground));

  return {
    playground: conta.playground && (pedePlayground || (!playgroundRecente && !fato && !materiaDeTexto)),
    figura: conta.figura && (pedeFigura || !anterior?.figura),
  };
}
