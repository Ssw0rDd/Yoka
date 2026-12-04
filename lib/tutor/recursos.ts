import type { Entrada, Linha, Sessao } from "./types";

// Freio barato, antes da escrita: decide se este turno pode ter playground e figura.
// O prompt já manda só fazer quando mexer ensina mais que ler. Aqui o servidor corta
// os casos óbvios, para o modelo nem gastar tokens num exemplo que não ajuda.

export type Recursos = { playground: boolean; figura: boolean };

const NENHUM: Recursos = { playground: false, figura: false };

// Pedido explícito vence o freio de repetição e de pergunta curta. A preferência da conta, não.
const PEDE_PLAYGROUND = /\b(playground|simula\w*|interativ\w*|mexer|manipul\w*|arrast\w*|deslizante|experiment\w*)\b/;
const PEDE_FIGURA = /\b(desenh\w*|figura|diagrama|esquema|grafico|ilustr\w*|visualiz\w*)\b/;

// Cumprimento, agradecimento e confirmação. Não há o que mostrar.
const CONVERSA_SOLTA = /^(oi|ola|opa|e ai|bom dia|boa tarde|boa noite|obrigad[oa]|brigad[oa]|valeu|vlw|ok|okay|beleza|blz|certo|entendi|show|legal|massa|top|sim|nao|tchau|ate mais|perfeito|claro)\b/;

// Pergunta de fato ou definição ("quem foi", "quando", "o que significa"): a resposta é uma frase,
// não uma relação para mexer. Figura ainda pode ajudar (um átomo, um mapa); playground, não.
const PERGUNTA_DE_FATO = /^(?:e |mas )?(?:o que (?:e|foi|significa|quer dizer)|quem (?:foi|e|era|inventou|descobriu|escreveu)|quando|em que ano|onde (?:fica|nasceu|foi)|qual (?:e|foi) (?:a|o) (?:data|capital|nome|significado|definicao|autor)|defin[ae]\w*|significado de)\b/;

// Matérias de texto e de tempo: o que ensina é a narrativa, o argumento ou a regra da língua.
const MATERIA_DE_TEXTO = /\b(historia|literatura|portugues|gramatica|redacao|filosofia|sociologia|ingles|espanhol|frances|lingua|interpretacao de texto|artes?)\b/;

// Quantas respostas do tutor um playground "segura": não aparece outro logo em seguida.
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
  // Voz é ouvida, não lida: nada de exemplo na tela. Prova, cartão e o resto não usam a escrita.
  if (entrada.type !== "fala" && entrada.type !== "escolha") return NENHUM;
  const conta: Recursos = { playground: sessao.exemplos !== false, figura: sessao.figuras !== false };
  if (!conta.playground && !conta.figura) return NENHUM;

  const texto = normal(aluno);
  const pedePlayground = PEDE_PLAYGROUND.test(texto);
  const pedeFigura = PEDE_FIGURA.test(texto);
  const recentes = ultimasDoTutor(sessao.recent, JANELA_PLAYGROUND);
  const anterior = recentes[0];

  // Escolha de opção segue a pergunta de recorte: é a primeira aula do assunto, sem freio de tamanho.
  if (entrada.type === "fala") {
    const n = palavras(texto);
    const solta = CONVERSA_SOLTA.test(texto) && (n <= 4 || !texto.includes("?"));
    // "por quê?", "e depois?", "não entendi": continuação da aula anterior, não aula nova.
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
