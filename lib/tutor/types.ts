import type { DesafioPublico } from "@/lib/desafio/jogar";
import type { Tom } from "./tom";

export type Funcao =
  | "triagem"
  | "pesquisa"
  | "escrita"
  | "prova"
  | "correcao"
  | "memoria"
  | "mapa"
  | "cartoes"
  | "desafio"
  | "resumo"
  | "explicar_de_volta"
  // Lê a imagem que o aluno mandou (texto e figuras) antes da conversa seguir.
  | "visao";

export type Memoria = {
  subject: string;
  level: string;
  goal: string;
  summary: string;
  strengths: string[];
  gaps: string[];
};

export type Linha = {
  role: "aluno" | "tutor";
  text: string;
  // Só em linha do tutor: título do playground e figura que aquela resposta já mostrou.
  // O servidor preenche a partir do turno salvo; o modelo lê para não repetir o exemplo.
  playground?: string;
  figura?: boolean;
};

// Passo que o tutor está dando agora, para a tela mostrar o que acontece.
// Só sai o que de fato acontece no turno. detalhe é texto curto, nunca URL.
export type Etapa = { id: "entender" | "buscar" | "escrever" | "desenhar" | "revisar"; detalhe?: string };

export const ETAPAS: readonly Etapa["id"][] = ["entender", "buscar", "escrever", "desenhar", "revisar"];

const TETO_DETALHE = 80;

// Lê uma etapa vinda de fora (fluxo, rede). id desconhecido ou forma errada: null.
// detalhe com endereço ou marca de HTML some; a etapa continua. Nunca é comando.
export function etapaValida(bruto: unknown): Etapa | null {
  if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return null;
  const { id, detalhe } = bruto as { id?: unknown; detalhe?: unknown };
  if (typeof id !== "string" || !(ETAPAS as readonly string[]).includes(id)) return null;
  if (detalhe !== undefined && typeof detalhe !== "string") return null;
  const texto = (detalhe ?? "")
    // Controle, largura zero e direção de texto não aparecem na tela.
    .replace(/[\u0000-\u001f\u007f​-‏‪-‮⁠-⁤﻿]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const seguro = texto && !/https?:|www\.|:\/\/|[<>]/i.test(texto)
    ? texto.length > TETO_DETALHE ? `${texto.slice(0, TETO_DETALHE - 1).trimEnd()}…` : texto
    : "";
  return seguro ? { id: id as Etapa["id"], detalhe: seguro } : { id: id as Etapa["id"] };
}

export type NoMapa = {
  id: string;
  title: string;
  parentId: string | null;
  mastery: "novo" | "estudando" | "firme";
  manual?: boolean;
};

export type Sessao = {
  chatId: string;
  memory: Memoria;
  recent: Linha[];
  mindMap: NoMapa[];
  // Frente dos cartões que já existem, para o modelo não repetir.
  cartoes?: string[];
  // Nome atual do chat, para o modelo repetir quando ainda servir.
  titulo?: string;
  // Jeito de falar. O texto do tom é escolhido no servidor; jeito é só uma preferência curta.
  tom?: Tom;
  jeito?: string;
  // false esconde o recurso mesmo se o modelo mandar. Ausente quer dizer permitido.
  exemplos?: boolean;
  figuras?: boolean;
  // Fala que estava tocando quando a pessoa cortou. Só o servidor preenche, a partir do turno salvo.
  falaEmCurso?: string;
};

export type Opcao = { key: string; label: string };

export type Fonte = { id: string; url: string; title: string; snippet: string };
export type Imagem = { id: string; url: string; title: string };

export type TipoQuestao = "multipla" | "escrita" | "rascunho";

// O que o aluno vê antes de entregar. Não tem resposta nem porquê.
export type ItemProva = { id: string; kind: TipoQuestao; stem: string; choices: Opcao[] };

// Fica só no servidor até a correção.
export type GabaritoItem = {
  id: string;
  kind: TipoQuestao;
  stem: string;
  choices: Opcao[];
  answer: string;
  why: string;
};
export type Gabarito = { provaId?: string; items: GabaritoItem[] };

export type Resposta = { id: string; key?: string; text?: string };

export type StatusQuestao = "certa" | "parcial" | "errada" | "branco";

export type ResultadoQuestao = {
  id: string;
  status: StatusQuestao;
  // Letra certa na múltipla escolha, resposta esperada na escrita.
  answer: string;
  explanation: string;
};

export type ProvaPublica = {
  id: string;
  revisao?: number;
  ambiguas?: string[];
  createdAt: string;
  // Ausente em provas corrigidas antes do registro desta data.
  correctedAt?: string;
  items: ItemProva[];
  respostas: Resposta[] | null;
  resultados: ResultadoQuestao[] | null;
  score: number | null;
  praise: string;
  critique: string;
};

export type Correcao = {
  provaId: string | undefined;
  respostas: Resposta[];
  resultados: ResultadoQuestao[];
  score: number;
  praise: string;
  critique: string;
};

export type Cartao = {
  id: string;
  frente: string;
  verso: string;
  caixa: number;
  proxima: string;
};

export type CorrecaoItem = { id: string; answer: string; correct: boolean };

export type Playground = { title: string; html: string };

export type TurnoPublico = {
  mode: "perguntar" | "explicar" | "corrigir" | "cartoes" | "erro";
  question: string;
  options: Opcao[];
  explanation: string;
  speechText: string;
  sources: Fonte[];
  images: Imagem[];
  playground: Playground | null;
  figura: string | null;
  praise: string;
  critique: string;
  mindMap: NoMapa[];
  exam: ItemProva[] | null;
  // Turnos de correção gravados antes da prova escrita usam este campo.
  shownAnswers: CorrecaoItem[];
  error: string;
  provaId?: string;
  results?: ResultadoQuestao[];
  score?: number;
  cardCount?: number;
};

// O que o cliente manda em cada turno. Em "voz", cortou diz que a pessoa falou por cima da Yoka.
export type Entrada =
  // imagem: JPEG em base64, sem o prefixo data:. Com imagem, o texto pode vir vazio.
  | { type: "fala"; text: string; imagem?: string }
  | { type: "escolha"; key: string; label: string }
  | { type: "prova" }
  | { type: "cartoes" }
  | { type: "desafio" }
  | { type: "resumo" }
  | { type: "explicar_de_volta"; text: string }
  | { type: "tentativa"; answers: Resposta[] }
  | { type: "voz"; text: string; cortou?: boolean };

// Parte de conteúdo no formato da OpenAI: texto ou imagem (data URL), para modelos com visão.
export type ParteModelo = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
// Imagem só na mensagem do usuário, como no formato da OpenAI.
export type MensagemModelo = { role: "system"; content: string } | { role: "user"; content: string | ParteModelo[] };

// Só o texto de uma mensagem, sem as imagens.
export function textoDaMensagem(mensagem: MensagemModelo | undefined): string {
  if (!mensagem) return "";
  if (typeof mensagem.content === "string") return mensagem.content;
  return mensagem.content.flatMap((parte) => (parte.type === "text" ? [parte.text] : [])).join("\n");
}

// Dependências externas do takeTurn (modelo, busca, prova guardada), passadas pela rota.
export type Portas = {
  // extra.aceitar confere a resposta: false passa ao próximo modelo da cadeia em vez de derrubar o turno.
  // extra.signal corta só esta chamada (ex.: memória e mapa que passaram da folga depois da escrita).
  // extra.voz: escrita da conversa por voz, na cadeia rápida da voz (gateway CADEIA_VOZ).
  complete: (
    funcao: Funcao,
    messages: MensagemModelo[],
    onPartial?: (bruto: string) => void,
    extra?: { aceitar?: (bruto: string) => boolean; signal?: AbortSignal; voz?: boolean },
  ) => Promise<string>;
  onWriting?: (texto: string) => void;
  // Avisa cada etapa real do turno. Falha aqui nunca derruba o turno.
  onEtapa?: (etapa: Etapa) => void;
  // signal corta só esta busca (a voz espera pouco por fonte).
  search: (query: string, signal?: AbortSignal) => Promise<{ sources: Fonte[]; images: Imagem[] }>;
  loadExam: (chatId: string) => Promise<Gabarito | null>;
  saveExam: (chatId: string, exam: Gabarito | null) => Promise<void>;
  signal?: AbortSignal;
  julgar?: (
    pedido: string,
    memoria: Pick<Memoria, "subject" | "level" | "goal">,
    signal?: AbortSignal,
  ) => Promise<{ rota: "explicar" | "perguntar" | "prova" | "cartoes"; confianca: number; abuso: number } | null>;
};

export type CodigoFalha = "conta" | "indisponivel" | "incompleto" | "sem-prova" | "outro";

export type Resultado = {
  turn: TurnoPublico;
  memory: Memoria;
  mindMap: NoMapa[];
  falha?: CodigoFalha;
  // Nome curto sugerido pelo modelo. A rota só aplica se a pessoa não renomeou.
  titulo?: string;
  prova?: ProvaPublica;
  correcao?: Correcao;
  cartoes?: { frente: string; verso: string }[];
  desafio?: DesafioPublico;
  desafioGabarito?: Gabarito;
  // O que o modelo de visão leu na imagem do aluno, para a rota guardar junto da fala.
  imagemDescricao?: string;
};

export function memoriaVazia(): Memoria {
  return { subject: "", level: "", goal: "", summary: "", strengths: [], gaps: [] };
}

export function turnoVazio(parcial: Partial<TurnoPublico> = {}): TurnoPublico {
  return {
    mode: "erro",
    question: "",
    options: [],
    explanation: "",
    speechText: "",
    sources: [],
    images: [],
    playground: null,
    figura: null,
    praise: "",
    critique: "",
    mindMap: [],
    exam: null,
    shownAnswers: [],
    error: "",
    ...parcial,
  };
}

export function textoDoTurno(turno: TurnoPublico): string {
  if (turno.mode === "erro") return turno.error;
  if (turno.mode === "perguntar") return turno.question;
  if (turno.mode === "corrigir") {
    return [turno.praise, turno.critique].filter(Boolean).join("\n\n");
  }
  return turno.explanation;
}
