// Textos e classes da espera do tutor: frases do balão, etapas do turno e preferências de animação.
import type { Entrada, Etapa, Linha } from "./types";

// Frases de espera: dizem o que o tutor faz, com calma. Não prometem progresso que
// ninguém mediu ("quase pronto", "está saindo"). O passo real vem das etapas do fluxo.
const INICIO: Record<string, string> = {
  fala: "Estou lendo a sua pergunta",
  escolha: "Estou seguindo a opção que você escolheu",
  prova: "Estou montando a prova com o que já vimos",
  tentativa: "Estou lendo as suas respostas",
  cartoes: "Estou escolhendo o que vale revisar",
  desafio: "Estou montando perguntas rápidas",
  resumo: "Estou relendo o chat para resumir",
  explicar_de_volta: "Estou comparando com o que o chat já cobriu",
  voz: "Estou pensando no que você disse",
};

// Depois de alguns segundos, só admite a espera. Nada de "já vai".
const DEMORA: Record<string, string> = {
  fala: "Uma explicação com cuidado leva alguns segundos",
  escolha: "Uma explicação com cuidado leva alguns segundos",
  prova: "Questões justas levam um pouco mais",
  tentativa: "Corrigir questão por questão leva um pouco mais",
  cartoes: "Ainda estou nisso",
  desafio: "Ainda estou nisso",
  resumo: "Ainda estou nisso",
  explicar_de_volta: "Ainda estou lendo o que você escreveu",
  voz: "Ainda estou nisso",
};

const LENTO = "Os modelos estão lentos, e eu sigo tentando";

// O que o tutor escreve em cada tipo de turno, para a etapa "escrever".
const ESCREVENDO: Record<string, string> = {
  fala: "Estou escrevendo a explicação",
  escolha: "Estou escrevendo a explicação",
  voz: "Estou preparando a resposta",
  prova: "Estou escrevendo as questões",
  tentativa: "Estou corrigindo cada questão",
  cartoes: "Estou escrevendo os cartões",
  desafio: "Estou escrevendo as perguntas",
  resumo: "Estou escrevendo o resumo",
  explicar_de_volta: "Estou comparando com o que o chat já cobriu",
};

export const TIPOS_ESPERA = ["fala", "escolha", "prova", "tentativa", "cartoes", "desafio", "resumo", "explicar_de_volta", "voz"] as const;
type TipoEspera = (typeof TIPOS_ESPERA)[number];
export type MensagensEspera = Partial<Record<TipoEspera, string>>;
export type AtividadeVisual = { indicador: "barras" | "pontos"; movimento: "padrao" | "suave" | "sem" };
export const ATIVIDADE_PADRAO: AtividadeVisual = { indicador: "barras", movimento: "padrao" };

export function limparAtividadeVisual(bruto: unknown): AtividadeVisual | null {
  if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return null;
  const dados = bruto as Record<string, unknown>;
  if (Object.keys(dados).length !== 2 || !Object.hasOwn(dados, "indicador") || !Object.hasOwn(dados, "movimento")) return null;
  if (dados.indicador !== "barras" && dados.indicador !== "pontos") return null;
  if (dados.movimento !== "padrao" && dados.movimento !== "suave" && dados.movimento !== "sem") return null;
  return { indicador: dados.indicador, movimento: dados.movimento };
}

// Frases de espera trocadas pelo admin. Um campo inválido recusa o objeto inteiro.
export function limparMensagensEspera(bruto: unknown): MensagensEspera | null {
  if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return null;
  const saida: MensagensEspera = {};
  for (const [tipo, valor] of Object.entries(bruto)) {
    if (!TIPOS_ESPERA.includes(tipo as TipoEspera) || typeof valor !== "string") return null;
    const texto = valor.replace(/\s+/g, " ").trim();
    if (texto.length > 90 || (texto.length > 0 && texto.length < 4) || /[<>]/.test(texto)) return null;
    if (texto) saida[tipo as TipoEspera] = texto;
  }
  return saida;
}

export function assuntoCurto(texto: string): string {
  const limpo = texto.replace(/\s+/g, " ").trim();
  if (limpo.length < 8) return "";
  if (limpo.length <= 42) return limpo;
  return `${limpo.slice(0, 42).trimEnd()}…`;
}

function comAssunto(frase: string, tipo: string, assunto: string) {
  if (!assunto || (tipo !== "fala" && tipo !== "voz" && tipo !== "escolha")) return frase;
  return `${frase}: ${assunto}`;
}

export function frasePensando(tipo: string, segundos: number, assunto = "", mensagensEspera: MensagensEspera = {}): string {
  const personalizada = mensagensEspera[tipo as TipoEspera];
  const inicio = comAssunto(personalizada ?? INICIO[tipo] ?? INICIO.fala, tipo, assunto);
  if (segundos > 75) return `${inicio}. ${LENTO}`;
  // Frase personalizada não ganha o complemento de demora; o aviso de lentidão vale para todas.
  if (!personalizada && segundos > 12) return `${inicio}. ${DEMORA[tipo] ?? DEMORA.fala}`;
  return inicio;
}

// Frase de uma etapa real do turno. detalhe vem do servidor já limpo (sem URL, curto).
export function fraseDaEtapa(etapa: Etapa, tipo = "fala"): string {
  const detalhe = (etapa.detalhe ?? "").replace(/\s+/g, " ").trim();
  if (etapa.id === "entender") return INICIO[tipo] ?? INICIO.fala!;
  if (etapa.id === "buscar") return detalhe ? `Estou buscando fontes sobre ${detalhe}` : "Estou buscando fontes";
  if (etapa.id === "desenhar") return "Estou montando o exemplo visual";
  if (etapa.id === "revisar") return "Estou conferindo a resposta";
  const base = ESCREVENDO[tipo] ?? ESCREVENDO.fala!;
  if (!detalhe) return base;
  return /^com\b/i.test(detalhe) ? `${base} ${detalhe}` : `${base}, ${detalhe}`;
}

// Sem etapa, a frase segue o tipo do pedido e o tempo. Com etapa, ela diz o passo real;
// a mensagem do admin continua valendo para o começo do turno.
export function fraseDoBalao(tipo: string, segundos: number, assunto: string, mensagens: MensagensEspera = {}, etapa?: Etapa | null): string {
  if (!etapa || etapa.id === "entender") return frasePensando(tipo, segundos, assuntoCurto(assunto), mensagens);
  const frase = fraseDaEtapa(etapa, tipo);
  return segundos > 75 ? `${frase}. ${LENTO}` : frase;
}

export function textoVisivelDaFase(erro: string, texto: string): string {
  return erro.trim() ? "" : texto;
}

export function anunciarFase(temErro: boolean): "off" | "polite" {
  return temErro ? "off" : "polite";
}

export function regiaoDoFio(vozAberta: boolean): "off" | "polite" {
  return vozAberta ? "off" : "polite";
}

export function classeDoGiro(movimento: AtividadeVisual["movimento"]): string {
  return `girando movimento-${movimento}`;
}

export function classeDosCartoes(movimento: AtividadeVisual["movimento"]): string {
  return `cartoes movimento-${movimento}`;
}

export function classeDoPainel(largo: boolean, movimento: AtividadeVisual["movimento"]): string {
  return `${largo ? "painel largo" : "painel"} movimento-${movimento}`;
}

export function classeDaQuestao(movimento: AtividadeVisual["movimento"], status = ""): string {
  const base = `questao movimento-${movimento}`;
  return status ? `${base} ${status}` : base;
}

export function classeDaFaixa(movimento: AtividadeVisual["movimento"], nivel = "info"): string {
  return `faixa faixa-${nivel} movimento-${movimento}`;
}

export function classeDasBoasVindas(movimento: AtividadeVisual["movimento"]): string {
  return `boas-vindas movimento-${movimento}`;
}

export function classeDaLateral(aberta: boolean, movimento: AtividadeVisual["movimento"]): string {
  return `${aberta ? "lateral aberta" : "lateral"} movimento-${movimento}`;
}

export function deveCorrerLetreiro(estoura: boolean, movimento: AtividadeVisual["movimento"], sistemaReduz: boolean): boolean {
  return estoura && movimento !== "sem" && !sistemaReduz;
}

export function duracaoDoLetreiro(caracteres: number, movimento: AtividadeVisual["movimento"]): number {
  const base = Math.max(8, caracteres / 3);
  return movimento === "suave" ? base * 2 : base;
}

export const AVISO_PARADA = "Parei. Essa pergunta não entrou na conta de hoje.";

export function textoDaFase(
  fase: "ouvindo" | "pensando" | "falando",
  segundos: number,
  assunto: string,
  mensagensEspera: MensagensEspera = {},
  nota = "",
  corrigindo = false,
): string {
  if (fase === "pensando") return frasePensando("voz", segundos, assunto, mensagensEspera);
  if (fase === "falando") return "Fale por cima para corrigir";
  if (nota) return nota;
  return corrigindo ? "Pode corrigir" : "Pode falar";
}

export function classeDaFala(
  recem: boolean,
  falando: boolean,
  atividade?: Pick<AtividadeVisual, "indicador" | "movimento">,
): string {
  return [
    "msg-tutor",
    falando ? "falando" : "",
    recem ? "chegou" : "",
    falando && atividade ? `indicador-${atividade.indicador}` : "",
    falando && atividade ? `movimento-${atividade.movimento}` : "",
  ].filter(Boolean).join(" ");
}

export function textoDeVoz(texto: string): string {
  return texto.replace(/\s+/g, " ").trim().slice(0, 3800);
}

// Põe no histórico o que a Yoka chegou a falar antes do corte, para o modelo saber onde parou.
export function comFalaInterrompida(recentes: Linha[], fala: string): Linha[] {
  const texto = fala.replace(/\s+/g, " ").trim().slice(0, 500);
  if (!texto) return recentes;
  const ultima = [...recentes].reverse().find((linha) => linha.role === "tutor");
  if (ultima?.text.trim() === texto) return recentes;
  return [...recentes, { role: "tutor", text: `No ar, antes do corte: ${texto}` }];
}

export function textoNaConversa(entrada: Entrada): string {
  if (entrada.type === "fala" || entrada.type === "voz") return entrada.text.trim();
  if (entrada.type === "escolha") return `${entrada.key}. ${entrada.label}`;
  if (entrada.type === "prova") return "Começar a prova";
  if (entrada.type === "cartoes") return "Gerar cartões de revisão";
  if (entrada.type === "desafio") return "Começar o desafio";
  if (entrada.type === "resumo") return "Resumir o chat";
  if (entrada.type === "explicar_de_volta") return entrada.text.trim();
  return "Entregar a prova";
}
