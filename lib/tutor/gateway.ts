import { Cancelado, ehCancelado } from "./cancelamento";
import { FUNCOES_DO_NIVEL, MODELOS, type IdModelo } from "./modelos";
import type { Funcao, MensagemModelo } from "./types";

export const CATALOGO = [
  "deepseek-freemium (free)",
  "qwen/qwen3.8-27b (free)",
  "nvidia/nemotron-3.5-super-vl-120b-a12b (free)",
  "openai/gpt-oss-120b (free)",
  "minimax-m3.1-flash:free",
  "openai/gpt-oss-20b (free)",
  "kafox-free",
] as const;

const PERMITIDOS = new Set<string>(CATALOGO);

const RAPIDA = [
  "openai/gpt-oss-20b (free)",
  "deepseek-freemium (free)",
  "nvidia/nemotron-3.5-super-vl-120b-a12b (free)",
  "kafox-free",
] as const;

const ESCRITA_PADRAO = [
  "deepseek-freemium (free)",
  "nvidia/nemotron-3.5-super-vl-120b-a12b (free)",
  "openai/gpt-oss-120b (free)",
  "kafox-free",
] as const;

export const CADEIA_VOZ = [
  "deepseek-freemium (free)",
  "nvidia/nemotron-3.5-super-vl-120b-a12b (free)",
  "openai/gpt-oss-120b (free)",
  "kafox-free",
] as const;

export const ROTULO_VOZ = "voz";

const VISAO = [
  "qwen/qwen3.8-27b (free)",
  "nvidia/nemotron-3.5-super-vl-120b-a12b (free)",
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
};

export const PRAZO_VOZ = { tentativaMs: 20_000, totalMs: 60_000, tetoMs: 60_000 };

export const OCIOSO_MS = 20_000;

const SOBRA_MINIMA_MS = 8_000;

const quarentenaPadrao = new Map<string, number>();
export const QUARENTENA_MS = 5 * 60_000;
export const QUARENTENA_SUMIU_MS = 6 * 3_600_000;

const BASTIDOR = new Set<Funcao>(["memoria", "mapa"]);

export type OpcoesChamada = {
  prazoMs: number;
  tetoMs?: number;
  prioridade?: number;
  signal?: AbortSignal;
  onPartial?: (bruto: string) => void;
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

  let ultimo: unknown;
  cadeia: for (const modelo of vivos.length ? vivos : cadeia) {
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      const sobra = totalMs - (agora() - inicio);
      if (sobra < SOBRA_MINIMA_MS) break cadeia;
      const inicioTentativa = agora();
      try {
        if (opcoes.signal?.aborted) throw new Cancelado();
        opcoes.onPartial?.("");
        const texto = await chamar(modelo, mensagens, {
          prazoMs: Math.min(tentativaMs, sobra),
          tetoMs,
          prioridade,
          signal: opcoes.signal,
          onPartial: opcoes.onPartial,
        });
        if (opcoes.aceitar && !opcoes.aceitar(texto)) throw new RespostaRecusada();
        registrar(modelo, inicioTentativa, true);
        quarentena.delete(modelo);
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
        if (sumiu) {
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
