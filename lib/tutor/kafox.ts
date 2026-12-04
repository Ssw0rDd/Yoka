import OpenAI from "openai";
import type { MensagemModelo } from "./types";
import type { OpcoesChamada } from "./gateway";
import { CATALOGO, OCIOSO_MS } from "./gateway";
import { Cancelado, ehCancelado } from "./cancelamento";
import { chamadaLocal } from "./local";
import { Fila } from "./fila";

export type Chamada = (modelo: string, mensagens: MensagemModelo[], opcoes?: OpcoesChamada) => Promise<string>;

// https://kafox.dev/docs#chat — Chat Completions e streaming SSE compatíveis com OpenAI.
const BASE_URL = "https://api.kafox.dev/v1";
const PRAZO_PADRAO_MS = 45_000;
const paralelo = Number(process.env.KAFOX_MAX_PARALELO);
// Uma fila por processo para todas as chamadas à Kafox: 4 ao mesmo tempo, ou KAFOX_MAX_PARALELO.
const filaKafox = new Fila(Number.isSafeInteger(paralelo) && paralelo > 0 ? paralelo : 4);

type Relogio = { prazoMs: number; tetoMs: number; ociosoMs: number };

// Prazo de uma tentativa que acompanha o stream: até o primeiro pedaço vale prazoMs; depois,
// cada pedaço renova a espera por OCIOSO_MS, até o teto. Stream saudável não é cortado no meio.
export function vigiaDoStream({ prazoMs, tetoMs, ociosoMs }: Relogio, externo?: AbortSignal) {
  const controle = new AbortController();
  let motivo: "prazo" | "ocioso" | "teto" | null = null;
  const cortar = (porque: "prazo" | "ocioso" | "teto") => () => {
    motivo ??= porque;
    controle.abort();
  };
  let espera = setTimeout(cortar("prazo"), prazoMs);
  const teto = setTimeout(cortar("teto"), Math.max(prazoMs, tetoMs));
  const cancelar = () => controle.abort();
  if (externo?.aborted) controle.abort();
  else externo?.addEventListener("abort", cancelar, { once: true });
  return {
    signal: controle.signal,
    motivo: () => motivo,
    // O stream deu sinal de vida: troca a espera do primeiro pedaço pela espera entre pedaços.
    vivo: () => {
      if (controle.signal.aborted) return;
      clearTimeout(espera);
      espera = setTimeout(cortar("ocioso"), ociosoMs);
    },
    parar: () => {
      clearTimeout(espera);
      clearTimeout(teto);
      externo?.removeEventListener("abort", cancelar);
    },
  };
}

async function completar(
  alvo: OpenAI,
  modelo: string,
  mensagens: MensagemModelo[],
  opcoes: OpcoesChamada,
) {
  const externo = opcoes.signal;
  const prazoMs = opcoes.prazoMs;
  const vigia = vigiaDoStream({ prazoMs, tetoMs: opcoes.tetoMs ?? prazoMs, ociosoMs: OCIOSO_MS }, externo);
  try {
    if (externo?.aborted) throw new Cancelado();
    const fluxo = await alvo.chat.completions.create(
      { model: modelo, messages: mensagens, temperature: 0.4, stream: true },
      // O timeout do SDK vale até os cabeçalhos; o corpo do stream é vigiado aqui.
      { signal: vigia.signal, timeout: prazoMs },
    );
    let texto = "";
    for await (const pedaco of fluxo) {
      // Qualquer pedaço (inclusive o raciocínio de modelos que pensam antes) mostra que o stream vive.
      vigia.vivo();
      // https://kafox.dev/docs#chat — uma falha pode chegar após o HTTP 200, como evento SSE.
      if ("error" in pedaco) {
        const falha = pedaco.error;
        const mensagem = falha && typeof falha === "object" && "message" in falha && typeof falha.message === "string"
          ? falha.message : "falha no stream";
        const codigo = falha && typeof falha === "object" && "code" in falha && typeof falha.code === "string"
          ? falha.code : "";
        throw new Error(`Kafox ${codigo}: ${mensagem}`);
      }
      const delta = pedaco.choices?.[0]?.delta?.content ?? "";
      if (!delta) continue;
      texto += delta;
      opcoes.onPartial?.(texto);
    }
    if (externo?.aborted) throw new Cancelado();
    if (!texto.trim()) throw new Error("resposta vazia");
    return texto;
  } catch (erro) {
    if (ehCancelado(erro) || externo?.aborted) throw new Cancelado();
    const motivo = vigia.motivo();
    if (motivo === "ocioso") throw new Error(`timed out: stream parado por ${Math.round(OCIOSO_MS / 1000)} s`);
    if (motivo === "teto") throw new Error(`timed out: stream passou de ${Math.round((opcoes.tetoMs ?? prazoMs) / 1000)} s`);
    if (motivo === "prazo") throw new Error(`timed out depois de ${Math.round(prazoMs / 1000)} s sem resposta`);
    throw erro;
  } finally {
    vigia.parar();
  }
}

export function criarChamadaKafox(apiKey: string): Chamada {
  const kafox = new OpenAI({ apiKey, baseURL: BASE_URL, timeout: PRAZO_PADRAO_MS, maxRetries: 0 });
  return (modelo, mensagens, opcoes) => {
    if (!CATALOGO.some((permitido) => permitido === modelo)) return Promise.reject(new Error("modelo não permitido"));
    return filaKafox.rodar(
      () => completar(kafox, modelo, mensagens, opcoes ?? { prazoMs: PRAZO_PADRAO_MS }),
      opcoes?.prioridade ?? 0,
      opcoes?.signal,
    );
  };
}

// KAFOX_API_KEY=local liga o modelo de mentira (local.ts), nunca em produção.
export function escolherChamada(): Chamada | null {
  const chave = process.env.KAFOX_API_KEY?.trim();
  if (!chave) return null;
  if (chave === "local") return process.env.NODE_ENV === "production" ? null : chamadaLocal;
  return criarChamadaKafox(chave);
}
