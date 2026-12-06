import { Cancelado, ehCancelado } from "./cancelamento";
import { FUNCOES_DO_NIVEL, MODELOS, type IdModelo } from "./modelos";
import type { Funcao, MensagemModelo } from "./types";

// Modelos de texto gratuitos conferidos em https://kafox.dev/api/public/pricing (dezembro de 2026).
// Só os que alguma cadeia usa: chamar um ID fora desta lista é recusado antes da rede.
// "command-a-plus-05-2026 (free)" e "glm-5.3-flash (free)" saíram da lista gratuita e não entram mais.
export const CATALOGO = [
  "deepseek-freemium (free)",
  "qwen/qwen3.8-27b (free)",
  "nvidia/nemotron-3.5-super-vl-120b-a12b (free)",
  "openai/gpt-oss-120b (free)",
  "minimax-m3.1-flash:free",
  "openai/gpt-oss-20b (free)",
  "nvidia/nemotron-3.5-lightning-30b-a3b (free)",
  "kafox-free",
] as const;

const PERMITIDOS = new Set<string>(CATALOGO);

// Bastidor (triagem, pesquisa, memória, mapa) pede JSON curto: modelos rápidos primeiro.
// gpt-oss-20b e o Nemotron Lightning respondem em poucos segundos; o 120b é a reserva com mais
// cabeça, e o roteador gratuito da Kafox fecha a cadeia.
const RAPIDA = [
  "openai/gpt-oss-20b (free)",
  "nvidia/nemotron-3.5-lightning-30b-a3b (free)",
  "openai/gpt-oss-120b (free)",
  "kafox-free",
] as const;

// Cadeia de escrita sem nível escolhido (chamadas fora da rota de turnos). A rota sempre manda o
// nível da pessoa, e aí vale a cadeia dele (lib/tutor/modelos.ts).
const ESCRITA_PADRAO = [
  "openai/gpt-oss-120b (free)",
  "qwen/qwen3.8-27b (free)",
  "openai/gpt-oss-20b (free)",
  "kafox-free",
] as const;

// Escrita da conversa por voz: a pessoa espera ouvindo, então vale o modelo bom mais rápido,
// seja qual for o nível escolhido. Voz é só do plano Tutor, que libera todos os níveis.
// gpt-oss-120b (~185 tok/s) primeiro; Qwen3.8-27B e gpt-oss-20b de reserva; o roteador fecha.
export const CADEIA_VOZ = [
  "openai/gpt-oss-120b (free)",
  "qwen/qwen3.8-27b (free)",
  "openai/gpt-oss-20b (free)",
  "kafox-free",
] as const;

// Rótulo do registro de uso (lib/admin/log.ts) para a escrita da voz, no lugar do nível.
export const ROTULO_VOZ = "voz";

// Leitura da imagem do aluno: só modelos gratuitos marcados com visão em
// https://kafox.dev/api/public/pricing ("vision": true). kafox-free fica de fora porque
// pode cair num modelo sem visão. O Qwen lê texto e fórmula bem e é rápido; o Nemotron VL é a reserva.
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
};

// tentativaMs: quanto uma tentativa espera o stream dar sinal de vida (primeiro pedaço).
// Depois que o modelo está mandando pedaços, a tentativa segue enquanto o stream estiver vivo
// (sem pausa maior que OCIOSO_MS) até tetoMs: um stream saudável não é cortado só pelo relógio.
// totalMs: depois dele, a cadeia não começa outra tentativa.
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
  // A imagem sobe junto com o pedido: o primeiro pedaço demora um pouco mais que num texto.
  visao: { tentativaMs: 45_000, totalMs: 75_000, tetoMs: 75_000 },
};

// Escrita da voz: JSON curto. Um modelo calado passa a vez mais cedo que na aula escrita.
export const PRAZO_VOZ = { tentativaMs: 20_000, totalMs: 60_000, tetoMs: 60_000 };

// Pausa máxima entre dois pedaços de um stream que já começou.
export const OCIOSO_MS = 20_000;

// Abaixo disso não vale começar outra tentativa: nenhum modelo responde a tempo.
const SOBRA_MINIMA_MS = 8_000;

// Modelos que acabaram de cair duas vezes seguidas ficam de fora por um tempo, para a cadeia
// não gastar uma tentativa neles a cada turno. Modelo que a Kafox diz não existir (404,
// "model not found") fica de fora bem mais: ele saiu da lista e só volta quando alguém conferir.
const quarentenaPadrao = new Map<string, number>();
export const QUARENTENA_MS = 5 * 60_000;
export const QUARENTENA_SUMIU_MS = 6 * 3_600_000;

// Bastidor espera atrás do que a pessoa vai ler, na fila de chamadas à Kafox.
const BASTIDOR = new Set<Funcao>(["memoria", "mapa"]);

export type OpcoesChamada = {
  // Espera pelo primeiro pedaço do stream.
  prazoMs: number;
  // Teto de uma tentativa com stream vivo.
  tetoMs?: number;
  prioridade?: number;
  signal?: AbortSignal;
  onPartial?: (bruto: string) => void;
};

// Uma tentativa de modelo, para o registro de uso (lib/admin/log.ts, tipo "modelo").
// nivel: o nível escolhido nas funções que a pessoa lê; "voz" na escrita da conversa por voz; null no bastidor.
export type UsoModelo = { funcao: Funcao; modelo: string; ms: number; ok: boolean; nivel: IdModelo | typeof ROTULO_VOZ | null };

export type OpcoesGateway = {
  agora?: () => number;
  prioridade?: number;
  signal?: AbortSignal;
  esperar?: (ms: number) => Promise<void>;
  quarentena?: Map<string, number>;
  // Uma linha por tentativa que falhou, para o log do servidor.
  aviso?: (linha: string) => void;
  onPartial?: (bruto: string) => void;
  // Nível escolhido pela pessoa. Só muda a cadeia das funções que ela lê (FUNCOES_DO_NIVEL).
  modelo?: IdModelo;
  // Turno de conversa por voz: a escrita usa CADEIA_VOZ e PRAZO_VOZ no lugar da cadeia do nível.
  // A rota só liga isto em entrada "voz", que já passou pelo freio do plano.
  voz?: boolean;
  // Cada tentativa, ok ou não (cancelamento não conta). Nunca leva texto do pedido ou da resposta.
  registrar?: (uso: UsoModelo) => void;
  // Confere a resposta antes de aceitar. false: a resposta não serve (JSON quebrado, campo
  // vazio) e a cadeia passa ao próximo modelo em vez de derrubar o turno.
  aceitar?: (texto: string) => boolean;
};

const dormir = (ms: number) => new Promise<void>((resolver) => setTimeout(resolver, ms));

// Status HTTP de um erro do SDK ou da rede: campo status/code ou o começo da mensagem.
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

// O modelo não existe mais na Kafox (ou nunca existiu). Indisponibilidade passageira (429, 5xx) não conta.
export function modeloSumiu(erro: unknown): boolean {
  const status = statusHttp(erro);
  if (status === 404) return true;
  if (status !== null && status !== 400 && status !== 422) return false;
  const mensagem = erro instanceof Error ? erro.message : typeof erro === "string" ? erro : "";
  const codigo = erro && typeof erro === "object" && "code" in erro && typeof erro.code === "string" ? erro.code : "";
  return SUMIU.test(`${codigo} ${mensagem}`);
}

// kafox.ts marca o 429 que bateu em duas chaves no mesmo modelo: aí o limite não é da chave,
// é do modelo (ou da cota grátis da conta), e outro modelo da cadeia ainda pode responder.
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

// A cadeia que vale para esta função: a do nível escolhido nas funções que a pessoa lê,
// a rápida no bastidor, a da voz na escrita falada. Sempre só IDs do catálogo.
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

// Roda uma função do tutor pela cadeia de modelos: até duas tentativas por modelo,
// quarentena para quem cai e prazo total por função.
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
      // O registro de uso nunca derruba o turno.
    }
  };
  const cadeia = cadeiaDe(funcao, nivel ?? undefined, voz);
  const vivos = cadeia.filter((modelo) => (quarentena.get(modelo) ?? 0) <= agora());
  const { tentativaMs, totalMs, tetoMs } = voz ? PRAZO_VOZ : PRAZOS[funcao];
  const prioridade = (opcoes.prioridade ?? 0) - (BASTIDOR.has(funcao) ? 0.5 : 0);
  const inicio = agora();

  let ultimo: unknown;
  // Se todos estiverem de castigo, tenta a cadeia inteira mesmo assim.
  cadeia: for (const modelo of vivos.length ? vivos : cadeia) {
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      const sobra = totalMs - (agora() - inicio);
      if (sobra < SOBRA_MINIMA_MS) break cadeia;
      const inicioTentativa = agora();
      try {
        if (opcoes.signal?.aborted) throw new Cancelado();
        // Prévia vazia: a tela apaga o texto parcial da tentativa anterior.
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
        // Modelo que saiu do catálogo da Kafox: castigo longo e o próximo da cadeia responde.
        if (sumiu) {
          quarentena.set(modelo, agora() + QUARENTENA_SUMIU_MS);
          break;
        }
        // A Kafox documenta 400/401/402/403 como falhas sem retry: pedido, chave, saldo ou permissão.
        // Fonte: https://kafox.dev/docs#erros
        if (status !== null && [400, 401, 402, 403].includes(status)) throw erro;
        if (status === 429 && limiteDoModelo(erro)) {
          // Todas as chaves barradas neste modelo: ele fica de fora pelo Retry-After e o próximo tenta.
          const esperaMs = retryAfterMs(erro, agora()) ?? 30_000;
          quarentena.set(modelo, agora() + Math.min(QUARENTENA_MS, Math.max(esperaMs, 1_000)));
          break;
        }
        if (status === 429) {
          // Limite de requisições da chave: trocar de modelo não abre outra vaga na mesma chave.
          // Fonte: https://kafox.dev/docs#limites
          if (tentativa === 1) throw erro;
          const esperaMs = retryAfterMs(erro, agora()) ?? 400 + Math.round(Math.random() * 400);
          if (esperaMs + SOBRA_MINIMA_MS > totalMs - (agora() - inicio)) throw erro;
          await aguardar(esperaMs);
          continue;
        }
        const instavel = (status !== null && status >= 500 && status <= 599) || /unavailable|rate limit/i.test(mensagem);
        if (instavel && tentativa === 0) {
          // Espera com sorteio, para dois turnos não baterem juntos de novo.
          await aguardar(400 + Math.round(Math.random() * 400));
          continue;
        }
        if (instavel) quarentena.set(modelo, agora() + QUARENTENA_MS);
        // Estouro de prazo, resposta vazia ou fora do formato: o próximo modelo tenta, e este
        // continua disponível para o próximo turno. Repetir o mesmo modelo costuma dar o mesmo.
        break;
      }
    }
  }
  if (ultimo instanceof Error) throw ultimo;
  throw new Error("modelos indisponíveis");
}
