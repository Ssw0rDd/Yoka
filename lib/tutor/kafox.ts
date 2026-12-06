import OpenAI from "openai";
import type { MensagemModelo } from "./types";
import type { OpcoesChamada } from "./gateway";
import { CATALOGO, OCIOSO_MS, retryAfterMs, statusHttp } from "./gateway";
import { Cancelado, ehCancelado } from "./cancelamento";
import { chamadaLocal } from "./local";
import { Fila } from "./fila";

export type Chamada = (modelo: string, mensagens: MensagemModelo[], opcoes?: OpcoesChamada) => Promise<string>;

const BASE_URL = "https://api.kafox.dev/v1";
const PRAZO_PADRAO_MS = 45_000;
const paralelo = Number(process.env.KAFOX_MAX_PARALELO);
const LIMITE_POR_CHAVE = Number.isSafeInteger(paralelo) && paralelo > 0 ? paralelo : 4;

const DESCANSO_429_MS = 20_000;
const DESCANSO_MAXIMO_429_MS = 60 * 60_000;
const DESCANSO_CONTA_MS = 30 * 60_000;
const BARRADA = new Set([401, 402, 403, 429]);

const MINUTO_MS = 60_000;
const HORA_MS = 60 * MINUTO_MS;
const ESPERA_MAXIMA_VAGA_MS = 15_000;

function inteiroDoAmbiente(nome: string, padrao: number): number {
  const valor = Number(process.env[nome]);
  return Number.isSafeInteger(valor) && valor > 0 ? valor : padrao;
}

function limites() {
  return { minuto: inteiroDoAmbiente("KAFOX_LIMITE_MINUTO", 55), hora: inteiroDoAmbiente("KAFOX_LIMITE_HORA", 1900) };
}

type ChaveKafox = {
  numero: number; cliente: OpenAI; fila: Fila; descansoAte: number; porModelo: Map<string, number>; envios: number[];
};

function livreEm(chave: ChaveKafox, modelo: string): number {
  return Math.max(chave.descansoAte, chave.porModelo.get(modelo) ?? 0);
}

function esperaPorVaga(chave: ChaveKafox, agora: number): number {
  const { envios } = chave;
  while (envios.length && envios[0]! <= agora - HORA_MS) envios.shift();
  const { minuto, hora } = limites();
  let espera = 0;
  if (envios.length >= minuto) espera = Math.max(espera, envios[envios.length - minuto]! + MINUTO_MS - agora);
  if (envios.length >= hora) espera = Math.max(espera, envios[envios.length - hora]! + HORA_MS - agora);
  return Math.max(0, espera);
}

function dormir(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(new Cancelado());
  return new Promise((resolver, rejeitar) => {
    const cancelar = () => {
      clearTimeout(timer);
      rejeitar(new Cancelado());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", cancelar);
      resolver();
    }, ms);
    signal?.addEventListener("abort", cancelar, { once: true });
  });
}

function semVaga(ms: number) {
  return Object.assign(new Error(`429 todas as chaves da Kafox no limite; vaga em ${Math.ceil(ms / 1000)} s`), {
    status: 429,
    headers: new Headers({ "retry-after": String(Math.ceil(ms / 1000)) }),
  });
}

const chavesVivas = new Map<string, ChaveKafox>();
let rodizio = 0;

function chaveViva(apiKey: string, numero: number): ChaveKafox {
  let chave = chavesVivas.get(apiKey);
  if (!chave) {
    chave = {
      numero,
      cliente: new OpenAI({
        apiKey, baseURL: BASE_URL, timeout: PRAZO_PADRAO_MS, maxRetries: 0,
        fetch: (entrada, opcoes) => globalThis.fetch(entrada, opcoes),
      }),
      fila: new Fila(LIMITE_POR_CHAVE),
      descansoAte: 0,
      porModelo: new Map(),
      envios: [],
    };
    chavesVivas.set(apiKey, chave);
  }
  return chave;
}

export function chavesKafox(ambiente: NodeJS.ProcessEnv = process.env): string[] {
  const bruto = [ambiente.KAFOX_API_KEYS, ambiente.KAFOX_API_KEY].filter(Boolean).join(",");
  return [...new Set(bruto.split(/[\s,;]+/).map((chave) => chave.trim()).filter(Boolean))];
}

function proximaChave(chaves: ChaveKafox[], modelo: string, tentadas: Set<ChaveKafox>, agora: number): ChaveKafox | null {
  const restantes = chaves.filter((chave) => !tentadas.has(chave));
  if (!restantes.length) return null;
  const acordadas = restantes.filter((chave) => livreEm(chave, modelo) <= agora);
  if (!acordadas.length) {
    if (tentadas.size) return null;
    return restantes.reduce((melhor, chave) => (livreEm(chave, modelo) < livreEm(melhor, modelo) ? chave : melhor));
  }
  const comVaga = acordadas.filter((chave) => esperaPorVaga(chave, agora) === 0);
  if (!comVaga.length) {
    return acordadas.reduce((melhor, chave) => (esperaPorVaga(chave, agora) < esperaPorVaga(melhor, agora) ? chave : melhor));
  }
  const inicio = rodizio++ % comVaga.length;
  let escolhida = comVaga[inicio]!;
  for (let passo = 1; passo < comVaga.length; passo++) {
    const chave = comVaga[(inicio + passo) % comVaga.length]!;
    if (chave.fila.carga < escolhida.fila.carga) escolhida = chave;
  }
  return escolhida;
}

async function ocuparVaga(chave: ChaveKafox, total: number, signal?: AbortSignal): Promise<number> {
  for (;;) {
    const espera = esperaPorVaga(chave, Date.now());
    if (espera === 0) break;
    if (espera > ESPERA_MAXIMA_VAGA_MS) {
      chave.descansoAte = Math.max(chave.descansoAte, Date.now() + espera);
      if (total > 1) console.warn(`[kafox] chave ${chave.numero} de ${total} no limite de requisições; volta em ${Math.ceil(espera / 1000)} s`);
      return espera;
    }
    await dormir(espera, signal);
  }
  chave.envios.push(Date.now());
  return 0;
}

function descansar(chave: ChaveKafox, modelo: string, status: number, erro: unknown, total: number) {
  const agora = Date.now();
  if (status === 429) {
    const ms = Math.min(DESCANSO_MAXIMO_429_MS, Math.max(retryAfterMs(erro, agora) ?? DESCANSO_429_MS, 1_000));
    chave.porModelo.set(modelo, Math.max(chave.porModelo.get(modelo) ?? 0, agora + ms));
    if (total > 1) console.warn(`[kafox] chave ${chave.numero} de ${total} descansando ${Math.round(ms / 1000)} s em ${modelo} (HTTP 429)`);
    return;
  }
  chave.descansoAte = Math.max(chave.descansoAte, agora + DESCANSO_CONTA_MS);
  console.warn(`[kafox] chave ${chave.numero} de ${total} descansando ${Math.round(DESCANSO_CONTA_MS / 1000)} s (HTTP ${status})`);
}

function limiteDoProvedor(erro: unknown): boolean {
  const corpo = erro && typeof erro === "object" && "error" in erro ? erro.error : null;
  const tipo = corpo && typeof corpo === "object" && "type" in corpo ? corpo.type : null;
  const texto = erro instanceof Error ? erro.message : "";
  return tipo === "gateway_error" || /limite do provedor|modelo grátis|provider/i.test(texto);
}

function motivo(erro: unknown): string {
  const texto = erro instanceof Error ? erro.message : String(erro);
  return texto.replace(/sk-[\w-]+/g, "sk-***").replace(/\s+/g, " ").slice(0, 160);
}

type Relogio = { prazoMs: number; tetoMs: number; ociosoMs: number };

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
      { signal: vigia.signal, timeout: prazoMs },
    );
    let texto = "";
    for await (const pedaco of fluxo) {
      vigia.vivo();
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

export function criarChamadaKafox(apiKeys: string | readonly string[]): Chamada {
  const lista = [...new Set(typeof apiKeys === "string" ? [apiKeys] : apiKeys)];
  const chaves = lista.map((apiKey, indice) => chaveViva(apiKey, indice + 1));
  return async (modelo, mensagens, opcoes) => {
    if (!CATALOGO.some((permitido) => permitido === modelo)) throw new Error("modelo não permitido");
    const base = opcoes ?? { prazoMs: PRAZO_PADRAO_MS };
    const tentadas = new Set<ChaveKafox>();
    let barradas429 = 0;
    let ultimo: unknown = new Error("nenhuma chave da Kafox disponível");
    const proxima = () => proximaChave(chaves, modelo, tentadas, Date.now());
    for (let chave = proxima(); chave; chave = proxima()) {
      tentadas.add(chave);
      let mandouTexto = false;
      const atual = chave;
      try {
        const resposta = await atual.fila.rodar<{ ok: true; texto: string } | { ok: false; esperaMs: number }>(
          async () => {
            const esperaMs = await ocuparVaga(atual, chaves.length, base.signal);
            if (esperaMs) return { ok: false, esperaMs };
            const texto = await completar(atual.cliente, modelo, mensagens, {
              ...base,
              onPartial: (parcial) => {
                if (parcial) mandouTexto = true;
                base.onPartial?.(parcial);
              },
            });
            return { ok: true, texto };
          },
          base.prioridade ?? 0,
          base.signal,
        );
        if (resposta.ok) return resposta.texto;
        ultimo = semVaga(resposta.esperaMs);
        continue;
      } catch (erro) {
        if (ehCancelado(erro) || base.signal?.aborted) throw erro;
        const status = statusHttp(erro);
        if (status === null || !BARRADA.has(status)) throw erro;
        descansar(atual, modelo, status, erro, chaves.length);
        if (mandouTexto) throw erro;
        if (status === 429) barradas429 += 1;
        if (status === 429 && (limiteDoProvedor(erro) || barradas429 >= 2)) {
          const ate = atual.porModelo.get(modelo) ?? Date.now();
          for (const outra of chaves) outra.porModelo.set(modelo, Math.max(outra.porModelo.get(modelo) ?? 0, ate));
          console.warn(`[kafox] ${modelo}: 429 em ${barradas429} de ${chaves.length} chaves; limite do modelo, não da chave (${motivo(erro)})`);
          throw Object.assign(erro instanceof Error ? erro : new Error(String(erro)), { limiteDoModelo: true });
        }
        ultimo = erro;
      }
    }
    throw ultimo;
  };
}

export function escolherChamada(): Chamada | null {
  const chaves = chavesKafox();
  if (!chaves.length) return null;
  if (chaves.length === 1 && chaves[0] === "local") return process.env.NODE_ENV === "production" ? null : chamadaLocal;
  return criarChamadaKafox(chaves.filter((chave) => chave !== "local"));
}
