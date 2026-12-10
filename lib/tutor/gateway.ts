import { Cancelado, ehCancelado } from "./cancelamento";
import { FUNCOES_DO_NIVEL, MODELOS, type IdModelo } from "./modelos";
import type { Funcao, MensagemModelo } from "./types";

export const CATALOGO = [
  "nvidia/nemotron-3.5-super-vl-120b-a12b (free)",
  "minimax-m3.1-flash:free",
  "qwen/qwen3.8-27b (free)",
  "openai/gpt-oss-120b (free)",
  "glm-4.5-flash (free)",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
  "deepseek-freemium (free)",
  "kafox-free",
] as const;

const PERMITIDOS = new Set<string>(CATALOGO);

export const ROTEADOR = "kafox-free";

const RAPIDA = [
  "nvidia/nemotron-3.5-super-vl-120b-a12b (free)",
  "minimax-m3.1-flash:free",
  "openai/gpt-oss-120b (free)",
  "kafox-free",
] as const;

const ESCRITA_PADRAO = [
  "nvidia/nemotron-3.5-super-vl-120b-a12b (free)",
  "minimax-m3.1-flash:free",
  "qwen/qwen3.8-27b (free)",
  "openai/gpt-oss-120b (free)",
  "glm-4.5-flash (free)",
  "deepseek-freemium (free)",
  "kafox-free",
] as const;

export const CADEIA_VOZ = [
  "minimax-m3.1-flash:free",
  "openai/gpt-oss-120b (free)",
  "nvidia/nemotron-3.5-super-vl-120b-a12b (free)",
  "kafox-free",
] as const;

export const ROTULO_VOZ = "voz";

const VISAO = [
  "qwen/qwen3.8-27b (free)",
  "nvidia/nemotron-3.5-super-vl-120b-a12b (free)",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
] as const;

export const CADEIAS: Record<Funcao, readonly string[]> = {
  triagem: RAPIDA,
  pesquisa: RAPIDA,
  memoria: RAPIDA,
  mapa: RAPIDA,
  escrita: ESCRITA_PADRAO,
  prova: ESCRITA_PADRAO,
  correcao: ESCRITA_PADRAO,
  cartoes: ESCRITA_PADRAO,
  desafio: ESCRITA_PADRAO,
  resumo: ESCRITA_PADRAO,
  explicar_de_volta: ESCRITA_PADRAO,
  visao: VISAO,
  conserto: ESCRITA_PADRAO,
  simulado: ESCRITA_PADRAO,
  calendario: ESCRITA_PADRAO,
  redacao: ESCRITA_PADRAO,
  acervo: ESCRITA_PADRAO,
};

export const PRAZOS: Record<Funcao, { tentativaMs: number; totalMs: number; tetoMs: number }> = {
  triagem: { tentativaMs: 25_000, totalMs: 45_000, tetoMs: 45_000 },
  pesquisa: { tentativaMs: 20_000, totalMs: 30_000, tetoMs: 30_000 },
  memoria: { tentativaMs: 30_000, totalMs: 60_000, tetoMs: 60_000 },
  mapa: { tentativaMs: 30_000, totalMs: 60_000, tetoMs: 60_000 },
  escrita: { tentativaMs: 60_000, totalMs: 120_000, tetoMs: 180_000 },
  prova: { tentativaMs: 75_000, totalMs: 150_000, tetoMs: 180_000 },
  correcao: { tentativaMs: 75_000, totalMs: 150_000, tetoMs: 180_000 },
  cartoes: { tentativaMs: 60_000, totalMs: 120_000, tetoMs: 150_000 },
  desafio: { tentativaMs: 60_000, totalMs: 120_000, tetoMs: 150_000 },
  resumo: { tentativaMs: 45_000, totalMs: 90_000, tetoMs: 120_000 },
  explicar_de_volta: { tentativaMs: 45_000, totalMs: 90_000, tetoMs: 120_000 },
  visao: { tentativaMs: 45_000, totalMs: 75_000, tetoMs: 75_000 },
  conserto: { tentativaMs: 30_000, totalMs: 45_000, tetoMs: 60_000 },
  simulado: { tentativaMs: 90_000, totalMs: 200_000, tetoMs: 240_000 },
  calendario: { tentativaMs: 60_000, totalMs: 120_000, tetoMs: 150_000 },
  redacao: { tentativaMs: 75_000, totalMs: 150_000, tetoMs: 180_000 },
  acervo: { tentativaMs: 90_000, totalMs: 200_000, tetoMs: 240_000 },
};

export const PRAZO_VOZ = { tentativaMs: 20_000, totalMs: 60_000, tetoMs: 60_000 };

export const OCIOSO_MS = 20_000;

const SOBRA_MINIMA_MS = 8_000;

const quarentenaPadrao = new Map<string, number>();
export const QUARENTENA_MS = 5 * 60_000;
export const QUARENTENA_SUMIU_MS = 6 * 3_600_000;
export const CASTIGO_CURTO_MS = 3 * 60_000;
const JANELA_CALADO_MS = 5 * 60_000;
const CALADO = new Set(["prazo", "formato", "resposta vazia"]);

type Tentativa = { em: number; ok: boolean; categoria: string };
type Saude = { tentativas: Tentativa[]; latenciaMs: Map<string, { ms: number; em: number }> };
const MEMORIA_TENTATIVAS = 8;
const JANELA_SAUDE_MS = 10 * 60_000;
const PESO_MEDIA = 0.3;
const FRACAO_LENTO = 0.5;
const FRACAO_PRAZO_DOENTE = 2 / 3;

const saudes = new WeakMap<Map<string, number>, Map<string, Saude>>();

function saudeDe(quarentena: Map<string, number>): Map<string, Saude> {
  let saude = saudes.get(quarentena);
  if (!saude) {
    saude = new Map();
    saudes.set(quarentena, saude);
  }
  return saude;
}

function recentes(saude: Saude | undefined, agora: number): Tentativa[] {
  return saude ? saude.tentativas.filter((tentativa) => tentativa.em > agora - JANELA_SAUDE_MS) : [];
}

function falhando(saude: Saude | undefined, agora: number): boolean {
  const lista = recentes(saude, agora);
  const falhas = lista.filter((tentativa) => !tentativa.ok).length;
  return falhas >= 2 && falhas > lista.length - falhas;
}

function falhandoCalado(saude: Saude | undefined, agora: number): boolean {
  return falhando(saude, agora) && recentes(saude, agora).some((tentativa) => !tentativa.ok && CALADO.has(tentativa.categoria));
}

function latenciaRecente(saude: Saude | undefined, chave: string, agora: number): number | undefined {
  const medida = saude?.latenciaMs.get(chave);
  return medida && medida.em > agora - JANELA_SAUDE_MS ? medida.ms : undefined;
}

function anotar(saude: Map<string, Saude>, modelo: string, tentativa: Tentativa) {
  let atual = saude.get(modelo);
  if (!atual) {
    atual = { tentativas: [], latenciaMs: new Map() };
    saude.set(modelo, atual);
  }
  atual.tentativas = [...recentes(atual, tentativa.em), tentativa].slice(-MEMORIA_TENTATIVAS);
  return atual;
}

export function ordenar(cadeia: readonly string[], doente: (modelo: string) => boolean): string[] {
  const fim = cadeia.at(-1) === ROTEADOR ? [ROTEADOR] : [];
  const meio = fim.length ? cadeia.slice(0, -1) : [...cadeia];
  const doentes = new Set(meio.filter(doente));
  return [...meio.filter((modelo) => !doentes.has(modelo)), ...meio.filter((modelo) => doentes.has(modelo)), ...fim];
}

export type SaudeDoModelo = {
  modelo: string;
  tentativas: number;
  falhas: number;
  porCategoria: Record<string, number>;
  latenciaMs: Record<string, number>;
  falhando: boolean;
  quarentenaAte: number | null;
};

export function saudeDosModelos(agora = Date.now(), quarentena = quarentenaPadrao): SaudeDoModelo[] {
  const saude = saudeDe(quarentena);
  return CATALOGO.map((modelo) => {
    const atual = saude.get(modelo);
    const lista = recentes(atual, agora);
    const porCategoria: Record<string, number> = {};
    for (const tentativa of lista) if (!tentativa.ok) porCategoria[tentativa.categoria] = (porCategoria[tentativa.categoria] ?? 0) + 1;
    const ate = quarentena.get(modelo) ?? 0;
    return {
      modelo,
      tentativas: lista.length,
      falhas: lista.filter((tentativa) => !tentativa.ok).length,
      porCategoria,
      latenciaMs: Object.fromEntries([...(atual?.latenciaMs.keys() ?? [])]
        .flatMap((chave) => {
          const ms = latenciaRecente(atual, chave, agora);
          return ms === undefined ? [] : [[chave, Math.round(ms)]];
        })),
      falhando: falhando(atual, agora),
      quarentenaAte: ate > agora ? ate : null,
    };
  });
}

const BASTIDOR = new Set<Funcao>(["memoria", "mapa"]);

export type OpcoesChamada = {
  prazoMs: number;
  tetoMs?: number;
  prioridade?: number;
  signal?: AbortSignal;
  onPartial?: (bruto: string) => void;
  onInicio?: () => void;
};

export type UsoModelo = { funcao: Funcao; modelo: string; ms: number; ok: boolean; nivel: IdModelo | typeof ROTULO_VOZ | null };

export type OpcoesGateway = {
  agora?: () => number;
  prioridade?: number;
  signal?: AbortSignal;
  esperar?: (ms: number) => Promise<void>;
  quarentena?: Map<string, number>;
  aviso?: (linha: string) => void;
  onPartial?: (bruto: string) => void;
  modelo?: IdModelo;
  voz?: boolean;
  registrar?: (uso: UsoModelo) => void;
  aceitar?: (texto: string) => boolean;
};

const dormir = (ms: number) => new Promise<void>((resolver) => setTimeout(resolver, ms));

export function statusHttp(erro: unknown): number | null {
  if (erro && typeof erro === "object") {
    for (const campo of ["status", "code"] as const) {
      if (!(campo in erro)) continue;
      const valor = (erro as Record<string, unknown>)[campo];
      const numero = typeof valor === "number" ? valor : typeof valor === "string" && /^\d{3}$/.test(valor) ? Number(valor) : null;
      if (numero !== null && Number.isInteger(numero) && numero >= 400 && numero <= 599) return numero;
    }
  }
  const mensagem = erro instanceof Error ? erro.message : "";
  const codigo = /^(?:HTTP\s+)?(4\d\d|5\d\d)\b/i.exec(mensagem)?.[1];
  return codigo ? Number(codigo) : null;
}

const SUMIU = /model[\w -]{0,20}not[_ -]?found|no such model|unknown model|invalid model|model[^\n]{0,60}?(?:not (?:available|supported)|does ?n[o']t exist|deprecated|removed|retired)|not available[^\n]{0,40}model|modelo (?:não encontrado|indisponível)/i;

export function modeloSumiu(erro: unknown): boolean {
  const status = statusHttp(erro);
  if (status === 404) return true;
  if (status !== null && status !== 400 && status !== 422) return false;
  const mensagem = erro instanceof Error ? erro.message : typeof erro === "string" ? erro : "";
  const codigo = erro && typeof erro === "object" && "code" in erro && typeof erro.code === "string" ? erro.code : "";
  return SUMIU.test(`${codigo} ${mensagem}`);
}

export function limiteDoModelo(erro: unknown): boolean {
  return Boolean(erro && typeof erro === "object" && "limiteDoModelo" in erro && erro.limiteDoModelo);
}

export function cotaEsgotada(erro: unknown): boolean {
  return Boolean(erro && typeof erro === "object" && "cotaEsgotada" in erro && erro.cotaEsgotada);
}

export function cotaDoDia(erro: unknown): boolean {
  return Boolean(erro && typeof erro === "object" && "cotaDoDia" in erro && erro.cotaDoDia);
}

export function retryAfterMs(erro: unknown, agora: number): number | null {
  if (!erro || typeof erro !== "object" || !("headers" in erro)) return null;
  const headers = erro.headers;
  if (!headers || typeof headers !== "object" || !("get" in headers) || typeof headers.get !== "function") return null;
  const valor = headers.get("retry-after");
  if (!valor) return null;
  const segundos = Number(valor);
  if (Number.isFinite(segundos) && segundos >= 0) return Math.ceil(segundos * 1_000);
  const data = Date.parse(valor);
  return Number.isFinite(data) ? Math.max(0, data - agora) : null;
}

export function cadeiaDe(funcao: Funcao, modelo?: IdModelo, voz = false): readonly string[] {
  if (voz && funcao === "escrita") return CADEIA_VOZ.filter((id) => PERMITIDOS.has(id));
  const doNivel = modelo && FUNCOES_DO_NIVEL.has(funcao) ? MODELOS.find((item) => item.id === modelo)?.cadeia : undefined;
  return (doNivel ?? CADEIAS[funcao]).filter((id) => PERMITIDOS.has(id));
}

class RespostaRecusada extends Error {
  constructor() {
    super("resposta fora do formato");
    this.name = "RespostaRecusada";
  }
}

export async function completeRole(
  funcao: Funcao,
  mensagens: MensagemModelo[],
  chamar: (modelo: string, mensagens: MensagemModelo[], opcoes?: OpcoesChamada) => Promise<string>,
  opcoes: OpcoesGateway = {},
): Promise<string> {
  const agora = opcoes.agora ?? Date.now;
  const esperar = opcoes.esperar ?? dormir;
  const aguardar = async (ms: number) => {
    const sinal = opcoes.signal;
    if (!sinal) return esperar(ms);
    if (sinal.aborted) throw new Cancelado();
    let cancelar!: () => void;
    const cancelamento = new Promise<never>((_resolver, rejeitar) => {
      cancelar = () => rejeitar(new Cancelado());
      sinal.addEventListener("abort", cancelar, { once: true });
    });
    try {
      await Promise.race([esperar(ms), cancelamento]);
    } finally {
      sinal.removeEventListener("abort", cancelar);
    }
  };
  const quarentena = opcoes.quarentena ?? quarentenaPadrao;
  const aviso = opcoes.aviso ?? ((linha: string) => console.warn(linha));
  const voz = opcoes.voz === true && funcao === "escrita";
  const nivel = !voz && opcoes.modelo && FUNCOES_DO_NIVEL.has(funcao) ? opcoes.modelo : null;
  const rotulo = voz ? ROTULO_VOZ : nivel;
  const registrar = (modelo: string, inicioTentativa: number, ok: boolean) => {
    if (!opcoes.registrar) return;
    try {
      opcoes.registrar({ funcao, modelo, ms: Math.max(0, Math.round(agora() - inicioTentativa)), ok, nivel: rotulo });
    } catch {
    }
  };
  const cadeia = cadeiaDe(funcao, nivel ?? undefined, voz);
  const vivos = cadeia.filter((modelo) => (quarentena.get(modelo) ?? 0) <= agora());
  const { tentativaMs, totalMs, tetoMs } = voz ? PRAZO_VOZ : PRAZOS[funcao];
  const prioridade = (opcoes.prioridade ?? 0) - (BASTIDOR.has(funcao) ? 0.5 : 0);
  const inicio = agora();
  const saude = saudeDe(quarentena);
  const chaveLatencia = voz ? ROTULO_VOZ : funcao;
  const agoraDoTurno = agora();
  const doentes = new Set(cadeia.filter((modelo) => {
    const atual = saude.get(modelo);
    const media = latenciaRecente(atual, chaveLatencia, agoraDoTurno);
    return falhando(atual, agoraDoTurno) || (media !== undefined && media > tentativaMs * FRACAO_LENTO);
  }));
  const ordem = ordenar(vivos.length ? vivos : cadeia, (modelo) => doentes.has(modelo));

  let ultimo: unknown;
  cadeia: for (const [posicao, modelo] of ordem.entries()) {
    const encurtar = falhandoCalado(saude.get(modelo), agoraDoTurno) && ordem.slice(posicao + 1).some((outro) => !doentes.has(outro));
    const prazoDoModelo = encurtar ? Math.round(tentativaMs * FRACAO_PRAZO_DOENTE) : tentativaMs;
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      const sobra = totalMs - (agora() - inicio);
      if (sobra < SOBRA_MINIMA_MS) break cadeia;
      const pelaSobra = sobra < prazoDoModelo;
      const inicioTentativa = agora();
      let inicioModelo: number | null = null;
      let primeiroPedaco: number | null = null;
      try {
        if (opcoes.signal?.aborted) throw new Cancelado();
        opcoes.onPartial?.("");
        const texto = await chamar(modelo, mensagens, {
          prazoMs: Math.min(prazoDoModelo, sobra),
          tetoMs,
          prioridade,
          signal: opcoes.signal,
          onPartial: (bruto) => {
            if (bruto && primeiroPedaco === null) primeiroPedaco = agora();
            opcoes.onPartial?.(bruto);
          },
          onInicio: () => {
            inicioModelo = agora();
            primeiroPedaco = null;
          },
        });
        if (opcoes.aceitar && !opcoes.aceitar(texto)) throw new RespostaRecusada();
        registrar(modelo, inicioTentativa, true);
        quarentena.delete(modelo);
        const em = agora();
        const atual = anotar(saude, modelo, { em, ok: true, categoria: "ok" });
        const ms = Math.max(0, (primeiroPedaco ?? em) - (inicioModelo ?? inicioTentativa));
        const anterior = latenciaRecente(atual, chaveLatencia, em);
        atual.latenciaMs.set(chaveLatencia, { ms: anterior === undefined ? ms : anterior + PESO_MEDIA * (ms - anterior), em });
        return texto;
      } catch (erro) {
        if (ehCancelado(erro) || opcoes.signal?.aborted) throw new Cancelado();
        registrar(modelo, inicioTentativa, false);
        ultimo = erro;
        const mensagem = erro instanceof Error ? erro.message : String(erro);
        const status = statusHttp(erro);
        const sumiu = modeloSumiu(erro);
        const categoria = sumiu ? "modelo indisponível"
          : status ? `HTTP ${status}`
            : erro instanceof RespostaRecusada ? "formato"
              : /timed out|timeout/i.test(mensagem) ? "prazo"
                : /resposta vazia/i.test(mensagem) ? "resposta vazia" : "falha";
        aviso(`[gateway] ${funcao} ${modelo}: ${categoria}`);
        if (cotaDoDia(erro)) throw erro;
        const semCulpa = categoria === "prazo" && pelaSobra && primeiroPedaco === null && /sem resposta|request timed out/i.test(mensagem);
        const doModelo = !semCulpa && !(status === 429 && !limiteDoModelo(erro)) && !(status !== null && status >= 400 && status <= 403);
        if (doModelo) anotar(saude, modelo, { em: agora(), ok: false, categoria });
        if (CALADO.has(categoria) && !semCulpa) {
          const vezes = recentes(saude.get(modelo), agora())
            .filter((anterior) => !anterior.ok && CALADO.has(anterior.categoria) && anterior.em > agora() - JANELA_CALADO_MS).length;
          if (vezes >= 2) {
            quarentena.set(modelo, Math.max(quarentena.get(modelo) ?? 0, agora() + CASTIGO_CURTO_MS));
            aviso(`[gateway] ${funcao} ${modelo}: ${vezes} falhas de prazo ou formato em 5 min; fora por ${CASTIGO_CURTO_MS / 60_000} min`);
          }
        }
        if (sumiu) {
          quarentena.set(modelo, agora() + QUARENTENA_SUMIU_MS);
          break;
        }
        if (cotaEsgotada(erro)) {
          quarentena.set(modelo, agora() + QUARENTENA_SUMIU_MS);
          break;
        }
        if (status !== null && [400, 401, 402, 403].includes(status)) throw erro;
        if (status === 429 && limiteDoModelo(erro)) {
          const esperaMs = retryAfterMs(erro, agora()) ?? 30_000;
          quarentena.set(modelo, agora() + Math.min(QUARENTENA_MS, Math.max(esperaMs, 1_000)));
          break;
        }
        if (status === 429) {
          if (tentativa === 1) throw erro;
          const esperaMs = retryAfterMs(erro, agora()) ?? 400 + Math.round(Math.random() * 400);
          if (esperaMs + SOBRA_MINIMA_MS > totalMs - (agora() - inicio)) throw erro;
          await aguardar(esperaMs);
          continue;
        }
        const instavel = (status !== null && status >= 500 && status <= 599) || /unavailable|rate limit/i.test(mensagem);
        if (instavel && tentativa === 0) {
          await aguardar(400 + Math.round(Math.random() * 400));
          continue;
        }
        if (instavel) quarentena.set(modelo, agora() + QUARENTENA_MS);
        break;
      }
    }
  }
  if (ultimo instanceof Error) throw ultimo;
  throw new Error("modelos indisponíveis");
}
