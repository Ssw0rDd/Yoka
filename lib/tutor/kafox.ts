import OpenAI from "openai";
import type { MensagemModelo } from "./types";
import type { OpcoesChamada } from "./gateway";
import { CATALOGO, OCIOSO_MS, ROTEADOR, retryAfterMs, statusHttp } from "./gateway";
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
const DESCANSO_CHAVE_MS = 30 * 60_000;
const DESCANSO_COTA_MS = 24 * 60 * 60_000;
const DESCANSO_DIA_MAXIMO_MS = 60 * 60_000;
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
  conta: number; numero: number; naConta: number; cliente: OpenAI; fila: Fila; descansoAte: number; recusadaAte: number;
  porModelo: Map<string, number>; semCota: Map<string, number>; semCotaDoDia: number; envios: number[]; ultimoUso: number;
};

function livreEm(chave: ChaveKafox, modelo: string): number {
  return Math.max(chave.descansoAte, chave.porModelo.get(modelo) ?? 0);
}

function semCotaEm(chave: ChaveKafox, modelo: string, agora: number): boolean {
  return (chave.semCota.get(modelo) ?? 0) > agora || chave.semCotaDoDia > agora;
}

function nomeDaChave(chave: ChaveKafox): string {
  return `conta ${chave.conta}, chave ${chave.numero} de ${chave.naConta}`;
}

function enviosRecentes(chave: ChaveKafox, agora: number): number {
  return chave.envios.filter((em) => em > agora - HORA_MS).length;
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
let usos = 0;

function chaveViva(apiKey: string): ChaveKafox {
  let chave = chavesVivas.get(apiKey);
  if (!chave) {
    chave = {
      conta: 1,
      numero: 1,
      naConta: 1,
      cliente: new OpenAI({
        apiKey, baseURL: BASE_URL, timeout: PRAZO_PADRAO_MS, maxRetries: 0,
        fetch: (entrada, opcoes) => globalThis.fetch(entrada, opcoes),
      }),
      fila: new Fila(LIMITE_POR_CHAVE),
      descansoAte: 0,
      recusadaAte: 0,
      porModelo: new Map(),
      semCota: new Map(),
      semCotaDoDia: 0,
      envios: [],
      ultimoUso: 0,
    };
    chavesVivas.set(apiKey, chave);
  }
  return chave;
}

export type ChaveDaConta = { conta: number; chave: string };

function listaDeChaves(bruto: string): string[] {
  return bruto.split(/[\s,;]+/).map((chave) => chave.trim()).filter(Boolean);
}

export function contasKafox(ambiente: NodeJS.ProcessEnv = process.env): ChaveDaConta[] {
  const grupos: string[][] = [];
  const numeradas = Object.keys(ambiente)
    .map((nome) => ({ nome, numero: /^KAFOX_CONTA_(\d+)$/.exec(nome)?.[1] }))
    .filter((item): item is { nome: string; numero: string } => item.numero !== undefined)
    .sort((a, b) => Number(a.numero) - Number(b.numero));
  for (const { nome } of numeradas) grupos.push(listaDeChaves(ambiente[nome] ?? ""));
  const umaConta = !contasAgrupadas(ambiente) && !somarContas(ambiente);
  const soltas: string[] = [];
  for (const bruto of [ambiente.KAFOX_API_KEYS, ambiente.KAFOX_API_KEY]) {
    if (!bruto) continue;
    if (bruto.includes("|")) grupos.push(...bruto.split("|").map(listaDeChaves));
    else if (umaConta) soltas.push(...listaDeChaves(bruto));
    else grupos.push(...listaDeChaves(bruto).map((chave) => [chave]));
  }
  if (soltas.length) grupos.push(soltas);
  const vistas = new Set<string>();
  const saida: ChaveDaConta[] = [];
  let conta = 0;
  for (const grupo of grupos) {
    const novas = [...new Set(grupo)].filter((chave) => !vistas.has(chave));
    if (!novas.length) continue;
    conta += 1;
    for (const chave of novas) {
      vistas.add(chave);
      saida.push({ conta, chave });
    }
  }
  return saida;
}

export function chavesKafox(ambiente: NodeJS.ProcessEnv = process.env): string[] {
  return contasKafox(ambiente).map(({ chave }) => chave);
}

export function somarContas(ambiente: NodeJS.ProcessEnv = process.env): boolean {
  return /^(?:1|true|sim)$/i.test((ambiente.KAFOX_SOMAR_CONTAS ?? "").trim());
}

function contasAgrupadas(ambiente: NodeJS.ProcessEnv): boolean {
  return Object.keys(ambiente).some((nome) => /^KAFOX_CONTA_\d+$/.test(nome) && listaDeChaves(ambiente[nome] ?? "").length > 0)
    || [ambiente.KAFOX_API_KEYS, ambiente.KAFOX_API_KEY].some((bruto) => bruto?.includes("|"));
}

function peso(chaves: ChaveKafox[], agora: number): [number, number, number] {
  let carga = 0;
  let envios = 0;
  let ultimo = 0;
  for (const chave of chaves) {
    carga += chave.fila.carga;
    envios += enviosRecentes(chave, agora);
    ultimo = Math.max(ultimo, chave.ultimoUso);
  }
  return [carga, envios, ultimo];
}

function maisLeve<T>(itens: T[], pesoDe: (item: T) => [number, number, number]): T {
  const inicio = rodizio++ % itens.length;
  let escolhido = itens[inicio]!;
  let menor = pesoDe(escolhido);
  for (let passo = 1; passo < itens.length; passo++) {
    const item = itens[(inicio + passo) % itens.length]!;
    const atual = pesoDe(item);
    const diferenca = atual.findIndex((valor, indice) => valor !== menor[indice]);
    if (diferenca >= 0 && atual[diferenca]! < menor[diferenca]!) {
      escolhido = item;
      menor = atual;
    }
  }
  return escolhido;
}

function contaDaVez(contas: number[], recusada: (conta: number) => boolean): number | undefined {
  return contas.find((conta) => !recusada(conta)) ?? contas[0];
}

function chavesDaVez(chaves: ChaveKafox[], somar: boolean, agora: number): ChaveKafox[] {
  if (somar) return chaves;
  const contas = [...new Set(chaves.map((chave) => chave.conta))];
  const daVez = contaDaVez(contas, (conta) => chaves.every((chave) => chave.conta !== conta || chave.recusadaAte > agora));
  return chaves.filter((chave) => chave.conta === daVez);
}

function proximaChave(chaves: ChaveKafox[], modelo: string, tentadas: Set<ChaveKafox>, agora: number): ChaveKafox | null {
  const restantes = chaves.filter((chave) => !tentadas.has(chave) && !semCotaEm(chave, modelo, agora));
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
  const livres = comVaga.filter((chave) => chave.fila.carga < LIMITE_POR_CHAVE);
  const candidatas = livres.length ? livres : comVaga;
  const conta = maisLeve([...new Set(candidatas.map((chave) => chave.conta))], (numero) =>
    peso(chaves.filter((chave) => chave.conta === numero), agora));
  return maisLeve(candidatas.filter((chave) => chave.conta === conta), (chave) => peso([chave], agora));
}

async function ocuparVaga(chave: ChaveKafox, total: number, signal?: AbortSignal): Promise<number> {
  for (;;) {
    const espera = esperaPorVaga(chave, Date.now());
    if (espera === 0) break;
    if (espera > ESPERA_MAXIMA_VAGA_MS) {
      chave.descansoAte = Math.max(chave.descansoAte, Date.now() + espera);
      if (total > 1) console.warn(`[kafox] ${nomeDaChave(chave)} no limite de requisições; volta em ${Math.ceil(espera / 1000)} s`);
      return espera;
    }
    await dormir(espera, signal);
  }
  chave.envios.push(Date.now());
  chave.ultimoUso = ++usos;
  return 0;
}

function descansar(chave: ChaveKafox, modelo: string, status: number, erro: unknown, total: number) {
  const agora = Date.now();
  if (status === 429) {
    const ms = Math.min(DESCANSO_MAXIMO_429_MS, Math.max(retryAfterMs(erro, agora) ?? DESCANSO_429_MS, 1_000));
    chave.porModelo.set(modelo, Math.max(chave.porModelo.get(modelo) ?? 0, agora + ms));
    if (total > 1) console.warn(`[kafox] ${nomeDaChave(chave)} descansando ${Math.round(ms / 1000)} s em ${modelo} (HTTP 429)`);
    return;
  }
  chave.descansoAte = Math.max(chave.descansoAte, agora + DESCANSO_CHAVE_MS);
  chave.recusadaAte = Math.max(chave.recusadaAte, agora + DESCANSO_CHAVE_MS);
  console.warn(`[kafox] ${nomeDaChave(chave)} descansando ${Math.round(DESCANSO_CHAVE_MS / 1000)} s (HTTP ${status})`);
}

function limiteDoProvedor(erro: unknown): boolean {
  const corpo = erro && typeof erro === "object" && "error" in erro ? erro.error : null;
  const tipo = corpo && typeof corpo === "object" && "type" in corpo ? corpo.type : null;
  const texto = erro instanceof Error ? erro.message : "";
  return tipo === "gateway_error" || /limite do provedor|modelo grátis|provider/i.test(texto);
}

const USO_UNICO = /uso\s+[uú]nico|one[\s-]?time/i;
const COTA_DO_DIA = /free_limit|cota\s+(?:gratuita\s+|gr[aá]tis\s+)?(?:di[aá]ria|do\s+dia|de\s+hoje)|tokens\s+gr[aá]tis\s+(?:por\s+dia|do\s+dia|de\s+hoje)|meia[\s-]?noite|daily\s+(?:free\s+)?(?:quota|limit)/i;
const COTA_DO_MODELO = /tokens\s+gr[aá]tis|usando\s+saldo/i;

function citaModelo(texto: string, modelo: string): boolean {
  const base = modelo.replace(/\s*\(free\)$|:free$/i, "").toLowerCase();
  const curto = base.split("/").at(-1) ?? base;
  const minusculo = texto.toLowerCase();
  return minusculo.includes(base) || minusculo.includes(curto);
}

function cotaGasta(erro: unknown, modelo: string): "modelo" | "dia" | null {
  const corpo = erro && typeof erro === "object" && "error" in erro ? erro.error : null;
  const campo = (nome: string) => (corpo && typeof corpo === "object" && nome in corpo ? String((corpo as Record<string, unknown>)[nome] ?? "") : "");
  const texto = `${erro instanceof Error ? erro.message : ""} ${campo("message")} ${campo("code")}`;
  if (modelo === ROTEADOR) return COTA_DO_DIA.test(texto) ? "dia" : null;
  if (USO_UNICO.test(texto)) return "modelo";
  if (COTA_DO_DIA.test(texto)) return "dia";
  return COTA_DO_MODELO.test(texto) && citaModelo(texto, modelo) ? "modelo" : null;
}

function fimDaCotaDoDia(agora: number): number {
  const meiaNoite = new Date(agora);
  meiaNoite.setUTCHours(24, 0, 0, 0);
  return Math.min(meiaNoite.getTime(), agora + DESCANSO_DIA_MAXIMO_MS);
}

function motivo(erro: unknown, chaves: readonly string[]): string {
  let texto = erro instanceof Error ? erro.message : String(erro);
  for (const chave of chaves) if (chave) texto = texto.split(chave).join("***");
  return texto.replace(/\b(sk-|kafox_)[\w-]+/gi, "$1***").replace(/\s+/g, " ").slice(0, 160);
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
    opcoes.onInicio?.();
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

export function criarChamadaKafox(
  apiKeys: string | readonly string[] | readonly ChaveDaConta[],
  { somar = false }: { somar?: boolean } = {},
): Chamada {
  const entrada = typeof apiKeys === "string" ? [apiKeys] : apiKeys;
  const lista = entrada.map((item, indice) => (typeof item === "string" ? { conta: somar ? indice + 1 : 1, chave: item } : item));
  const unicas: ChaveDaConta[] = [];
  for (const item of lista) if (!unicas.some((outra) => outra.chave === item.chave)) unicas.push(item);
  const chaves = unicas.map(({ conta, chave: apiKey }) => {
    const chave = chaveViva(apiKey);
    const daConta = unicas.filter((item) => item.conta === conta);
    chave.conta = conta;
    chave.numero = daConta.findIndex((item) => item.chave === apiKey) + 1;
    chave.naConta = daConta.length;
    return chave;
  });
  const segredos = unicas.map(({ chave }) => chave);
  const totalDeContas = new Set(chaves.map((chave) => chave.conta)).size;
  const onde = (daVez: ChaveKafox[]) => {
    if (totalDeContas === 1) return "na única conta";
    return somar ? `nas ${totalDeContas} contas` : `na conta ${daVez[0]?.conta ?? 1}`;
  };
  const naConta = (conta: number, marcar: (chave: ChaveKafox) => void) => {
    for (const chave of chaves) if (chave.conta === conta) marcar(chave);
  };
  return async (modelo, mensagens, opcoes) => {
    if (!CATALOGO.some((permitido) => permitido === modelo)) throw new Error("modelo não permitido");
    const base = opcoes ?? { prazoMs: PRAZO_PADRAO_MS };
    const tentadas = new Set<ChaveKafox>();
    let barradas429 = 0;
    let semCotaDoModelo: unknown = null;
    let semCotaDoDia: unknown = null;
    let ultimo: unknown = new Error("nenhuma chave da Kafox disponível");
    const proxima = () => {
      const agora = Date.now();
      return proximaChave(chavesDaVez(chaves, somar, agora), modelo, tentadas, agora);
    };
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
        const cota = status === 429 ? cotaGasta(erro, modelo) : null;
        if (cota === "modelo") {
          const ate = Date.now() + DESCANSO_COTA_MS;
          naConta(atual.conta, (chave) => chave.semCota.set(modelo, Math.max(chave.semCota.get(modelo) ?? 0, ate)));
          if (chaves.length > 1) {
            console.warn(`[kafox] ${nomeDaChave(atual)}: cota grátis de uso único gasta em ${modelo}; a conta fica fora dele por ${DESCANSO_COTA_MS / HORA_MS} h`);
          }
          if (mandouTexto) throw erro;
          semCotaDoModelo = erro;
          ultimo = erro;
          continue;
        }
        if (cota === "dia") {
          const agora = Date.now();
          const ate = fimDaCotaDoDia(agora);
          naConta(atual.conta, (chave) => { chave.semCotaDoDia = Math.max(chave.semCotaDoDia, ate); });
          if (chaves.length > 1) {
            console.warn(`[kafox] ${nomeDaChave(atual)}: cota grátis do dia gasta; a conta fica fora de todos os modelos por ${Math.ceil((ate - agora) / MINUTO_MS)} min`);
          }
          if (mandouTexto) throw erro;
          semCotaDoDia = erro;
          ultimo = erro;
          continue;
        }
        descansar(atual, modelo, status, erro, chaves.length);
        if (mandouTexto) throw erro;
        if (status === 429) barradas429 += 1;
        if (status === 429 && (limiteDoProvedor(erro) || barradas429 >= 2)) {
          const ate = atual.porModelo.get(modelo) ?? Date.now();
          for (const outra of chaves) outra.porModelo.set(modelo, Math.max(outra.porModelo.get(modelo) ?? 0, ate));
          console.warn(`[kafox] ${modelo}: 429 em ${barradas429} de ${chaves.length} chaves; limite do modelo, não da chave (${motivo(erro, segredos)})`);
          throw Object.assign(erro instanceof Error ? erro : new Error(String(erro)), { limiteDoModelo: true });
        }
        ultimo = erro;
      }
    }
    const agora = Date.now();
    const daVez = chavesDaVez(chaves, somar, agora);
    if (daVez.length && daVez.every((chave) => chave.semCotaDoDia > agora)) {
      if (semCotaDoDia) console.warn(`[kafox] cota grátis do dia esgotada ${onde(daVez)}`);
      const erro = semCotaDoDia instanceof Error ? semCotaDoDia : new Error("429 cota grátis do dia esgotada nas contas da Kafox");
      throw Object.assign(erro, { status: 429, cotaDoDia: true });
    }
    if (daVez.length && daVez.every((chave) => semCotaEm(chave, modelo, agora))) {
      if (semCotaDoModelo) console.warn(`[kafox] ${modelo}: cota grátis esgotada ${onde(daVez)}`);
      const erro = semCotaDoModelo instanceof Error ? semCotaDoModelo : new Error(`429 cota grátis de ${modelo} esgotada nas contas da Kafox`);
      throw Object.assign(erro, { status: 429, limiteDoModelo: true, cotaEsgotada: true });
    }
    throw ultimo;
  };
}

export type EstadoDaChave = {
  conta: number;
  chave: number;
  chavesNaConta: number;
  enviosUltimaHora: number;
  carga: number;
  descansandoAte: number | null;
  modelosDescansando: { modelo: string; ate: number }[];
  semCota: { modelo: string; ate: number }[];
  semCotaDoDiaAte: number | null;
  reserva: boolean;
};

export function estadoDasChaves(
  agora = Date.now(),
  contas: readonly ChaveDaConta[] = contasKafox(),
  somar = somarContas(),
): EstadoDaChave[] {
  const validas = contas.filter(({ chave }) => chave !== "local");
  const futuros = (mapa: Map<string, number> | undefined) => [...(mapa ?? [])]
    .filter(([, ate]) => ate > agora)
    .map(([modelo, ate]) => ({ modelo, ate }));
  const numeros = [...new Set(validas.map(({ conta }) => conta))];
  const daVez = somar ? undefined : contaDaVez(numeros, (conta) => validas.every((item) =>
    item.conta !== conta || (chavesVivas.get(item.chave)?.recusadaAte ?? 0) > agora));
  return validas.map(({ conta, chave: apiKey }) => {
    const daConta = validas.filter((item) => item.conta === conta);
    const viva = chavesVivas.get(apiKey);
    return {
      conta,
      chave: daConta.findIndex((item) => item.chave === apiKey) + 1,
      chavesNaConta: daConta.length,
      enviosUltimaHora: viva ? enviosRecentes(viva, agora) : 0,
      carga: viva?.fila.carga ?? 0,
      descansandoAte: viva && viva.descansoAte > agora ? viva.descansoAte : null,
      modelosDescansando: futuros(viva?.porModelo),
      semCota: futuros(viva?.semCota),
      semCotaDoDiaAte: viva && viva.semCotaDoDia > agora ? viva.semCotaDoDia : null,
      reserva: daVez !== undefined && conta !== daVez && conta !== numeros[0],
    };
  });
}

const avisosDeInicio = new Set<string>();

function linhaDeInicio(validas: readonly ChaveDaConta[], somar: boolean): string | null {
  const totalDeContas = new Set(validas.map(({ conta }) => conta)).size;
  if (contasAgrupadas(process.env)) {
    if (totalDeContas < 2) return null;
    const modo = somar ? "sim (as contas se revezam e uma cobre a cota da outra)" : "não (só a conta 1 atende; as outras só com erro de chave)";
    return `[kafox] ${totalDeContas} contas, ${validas.length} chaves; somar contas: ${modo}`;
  }
  if (validas.length < 2) return null;
  return somar
    ? `[kafox] ${validas.length} chaves sem conta marcada: cada uma é a própria conta (somar contas: sim)`
    : `[kafox] ${validas.length} chaves sem conta marcada: tratadas como 1 conta (somar contas: não)`;
}

export function escolherChamada(): Chamada | null {
  const contas = contasKafox();
  if (!contas.length) return null;
  if (contas.length === 1 && contas[0]!.chave === "local") return process.env.NODE_ENV === "production" ? null : chamadaLocal;
  const validas = contas.filter(({ chave }) => chave !== "local");
  const somar = somarContas();
  const linha = linhaDeInicio(validas, somar);
  if (linha && !avisosDeInicio.has(linha)) {
    avisosDeInicio.add(linha);
    console.info(linha);
  }
  return criarChamadaKafox(validas, { somar });
}
