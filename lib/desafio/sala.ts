import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import type { Chat, TentativaProva } from "@/lib/diario/diario";
import type { GabaritoItem, ItemProva } from "@/lib/tutor/types";
import { itemPublico } from "./parser";
import { SEGUNDOS_DESAFIO } from "./jogar";

// Sala de desafio ao vivo: o dono conduz as fases e quem tem o código entra e responde.
// Sem 0, 1, I e O, que se confundem ao ditar o código.
export const ALFABETO_SALA = "CDEFGHJKLMNPQRSTUVWXYZ23456789";
export const TETO_SALA = 80;
export const TETO_PARTICIPANTES_SALA = 16;

export type FaseSala = "aguardando" | "pergunta" | "revisao" | "encerrada";
export type ParticipanteSala = {
  id: string;
  tokenHash: string;
  respostas: { indice: number; key: string }[];
};

export type EstadoSalaPublica = {
  codigo: string;
  fase: FaseSala;
  indice: number;
  total: number;
  revisao: number;
  terminaEm: string | null;
  servidorEm: string;
  item: ItemProva | null;
  participando: boolean;
  respondeu: boolean;
  resultado: { answer: string; explanation: string; status: "certa" | "errada" | "branco"; minhaResposta: string } | null;
  score: number | null;
  aberta: boolean;
};

export type SalaDesafio = {
  desafioId: string;
  hash: string;
  codigo: string;
  criadoEm: string;
  gabarito: GabaritoItem[];
  tentativas: TentativaProva[];
  // Campos ausentes em salas criadas antes do jogo compartilhado: começam em espera.
  fase?: FaseSala;
  indice?: number;
  revisao?: number;
  terminaEm?: string | null;
  participantes?: ParticipanteSala[];
};

// O token do participante vai em cookie; na sala fica só o hash.
export function novoTokenParticipante(): string {
  return randomBytes(32).toString("base64url");
}

export function hashDoParticipante(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function participanteDaSala(sala: SalaDesafio, tokenHash: string | null): ParticipanteSala | null {
  return tokenHash ? (sala.participantes ?? []).find((item) => item.tokenHash === tokenHash) ?? null : null;
}

// A pergunta vira revisão sozinha quando o prazo passa, sem precisar gravar nada.
export function faseDaSala(sala: SalaDesafio, agora = Date.now()): FaseSala {
  const fase = sala.fase ?? (sala.tentativas.length >= TETO_SALA ? "encerrada" : "aguardando");
  if (fase !== "pergunta") return fase;
  const prazo = Date.parse(sala.terminaEm ?? "");
  return !Number.isFinite(prazo) || agora >= prazo ? "revisao" : "pergunta";
}

// O que cada pessoa vê. Resposta certa e explicação só aparecem na revisão.
export function estadoDaSala(sala: SalaDesafio, tokenHash: string | null = null, agora = Date.now()): EstadoSalaPublica {
  const fase = faseDaSala(sala, agora);
  const indice = sala.indice ?? 0;
  const participante = participanteDaSala(sala, tokenHash);
  const resposta = participante?.respostas.find((item) => item.indice === indice)?.key ?? "";
  const questao = sala.gabarito[indice];
  const mostrarRevisao = fase === "revisao" && Boolean(questao);
  const status = !resposta ? "branco" : resposta === questao?.answer ? "certa" : "errada";
  return {
    codigo: sala.codigo,
    fase,
    indice,
    total: sala.gabarito.length,
    revisao: sala.revisao ?? 0,
    terminaEm: fase === "pergunta" ? sala.terminaEm ?? null : null,
    servidorEm: new Date(agora).toISOString(),
    item: fase === "pergunta" || fase === "revisao" ? (questao ? itemPublico(questao) : null) : null,
    participando: Boolean(participante),
    respondeu: Boolean(resposta),
    resultado: mostrarRevisao && questao ? {
      answer: questao.answer,
      explanation: questao.why.slice(0, 800),
      status,
      minhaResposta: resposta,
    } : null,
    score: fase === "encerrada" && participante ? pontuarParticipante(sala, participante) : null,
    // TETO_SALA soma tentativas já fechadas e participantes atuais.
    aberta: fase !== "encerrada" && (sala.participantes ?? []).length < TETO_PARTICIPANTES_SALA
      && sala.tentativas.length + (sala.participantes ?? []).length < TETO_SALA,
  };
}

function pontuarParticipante(sala: SalaDesafio, participante: ParticipanteSala): number {
  return participante.respostas.reduce((total, item) =>
    total + Number(sala.gabarito[item.indice]?.answer === item.key), 0);
}

export function entrarNaSala(sala: SalaDesafio, tokenHash: string): "entrou" | "existente" | "cheia" | "encerrada" {
  if (participanteDaSala(sala, tokenHash)) return "existente";
  if (faseDaSala(sala) === "encerrada") return "encerrada";
  if ((sala.participantes ?? []).length >= TETO_PARTICIPANTES_SALA
    || sala.tentativas.length + (sala.participantes ?? []).length >= TETO_SALA) return "cheia";
  sala.participantes ??= [];
  sala.participantes.push({ id: randomUUID(), tokenHash, respostas: [] });
  return "entrou";
}

// revisao funciona como versão: ação com número velho (clique duplo, outra aba) é recusada.
export function avancarSala(sala: SalaDesafio, acao: "iniciar" | "revelar" | "proxima" | "encerrar", revisao: number, agora = Date.now()): boolean {
  if (revisao !== (sala.revisao ?? 0)) return false;
  const fase = faseDaSala(sala, agora);
  if (acao === "iniciar" && fase !== "aguardando") return false;
  if (acao === "revelar" && fase !== "pergunta") return false;
  if (acao === "proxima" && fase !== "revisao") return false;
  if (acao === "encerrar" && fase === "encerrada") return false;
  if (acao === "encerrar" || (acao === "proxima" && (sala.indice ?? 0) + 1 >= sala.gabarito.length)) {
    sala.fase = "encerrada";
    sala.terminaEm = null;
    // Ao encerrar, quem respondeu algo vira tentativa com o próprio id, para não duplicar.
    for (const participante of sala.participantes ?? []) {
      if (participante.respostas.length === 0 || sala.tentativas.some((item) => item.id === participante.id)) continue;
      sala.tentativas.push({
        id: participante.id,
        quando: new Date(agora).toISOString(),
        score: pontuarParticipante(sala, participante),
        itens: sala.gabarito.length,
      });
    }
  } else if (acao === "revelar") {
    sala.fase = "revisao";
    sala.terminaEm = null;
  } else {
    sala.fase = "pergunta";
    if (acao === "proxima") sala.indice = (sala.indice ?? 0) + 1;
    else sala.indice = 0;
    sala.terminaEm = new Date(agora + SEGUNDOS_DESAFIO * 1000).toISOString();
  }
  sala.revisao = revisao + 1;
  return true;
}

// Uma resposta por pergunta. Reenviar a mesma letra não muda nada; trocar de letra é recusado.
export function responderSala(sala: SalaDesafio, tokenHash: string, indice: number, revisao: number, key: string, agora = Date.now()): "gravada" | "repetida" | "recusada" {
  const participante = participanteDaSala(sala, tokenHash);
  if (!participante) return "recusada";
  const resposta = participante.respostas.find((item) => item.indice === indice);
  if (resposta) return resposta.key === key ? "repetida" : "recusada";
  if (faseDaSala(sala, agora) !== "pergunta" || indice !== sala.indice || revisao !== sala.revisao) return "recusada";
  if (!sala.gabarito[indice]?.choices.some((opcao) => opcao.key === key)) return "recusada";
  participante.respostas.push({ indice, key });
  return "gravada";
}

export function novoCodigoSala(): string {
  let codigo = "";
  for (let i = 0; i < 6; i += 1) codigo += ALFABETO_SALA[randomInt(ALFABETO_SALA.length)];
  return codigo;
}

// A sala é achada pelo hash do código.
export function hashDoCodigo(codigo: string): string {
  return createHash("sha256").update(codigo).digest("hex");
}

export function codigoLimpo(bruto: string): string | null {
  const codigo = bruto.trim().toUpperCase();
  if (codigo.length !== 6) return null;
  if (![...codigo].every((letra) => ALFABETO_SALA.includes(letra))) return null;
  return codigo;
}

export function salaAtiva(chat: Chat, desafioId: string): SalaDesafio | null {
  return (chat.desafioSalas ?? []).find((item) => item.desafioId === desafioId) ?? null;
}

export function gravarSala(chat: Chat, desafioId: string, gabarito: GabaritoItem[]): SalaDesafio {
  const viva = salaAtiva(chat, desafioId);
  if (viva) return viva;
  const codigo = novoCodigoSala();
  const sala: SalaDesafio = {
    desafioId,
    hash: hashDoCodigo(codigo),
    codigo,
    criadoEm: new Date().toISOString(),
    gabarito,
    tentativas: [],
  };
  chat.desafioSalas = [...(chat.desafioSalas ?? []).filter((item) => item.desafioId !== desafioId), sala];
  return sala;
}

// Desafio atual do chat primeiro; para um antigo, vale a cópia guardada na sala.
export function gabaritoDaSala(chat: Chat, desafioId: string): GabaritoItem[] | null {
  if (chat.desafio?.provaId === desafioId) return chat.desafio.items;
  return salaAtiva(chat, desafioId)?.gabarito ?? null;
}

export function registrarTentativaSala(sala: SalaDesafio, score: number): TentativaProva | "cheio" {
  if (sala.tentativas.length >= TETO_SALA) return "cheio";
  const tentativa: TentativaProva = {
    id: crypto.randomUUID(),
    quando: new Date().toISOString(),
    score,
    itens: sala.gabarito.length,
  };
  sala.tentativas.push(tentativa);
  return tentativa;
}
