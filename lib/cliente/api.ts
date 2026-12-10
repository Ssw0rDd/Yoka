import type { ChatPublico, TentativaProva } from "@/lib/diario/diario";
import type { Perfil } from "@/lib/diario/perfil";
import type { Traco } from "@/lib/desenho/tracos";
import type { EstadoSalaPublica } from "@/lib/desafio/sala";
import { publicarPausa, type Pausa } from "@/lib/identidade/pausa";
import { etapaValida, type Entrada, type Etapa, type ItemProva, type Resposta, type ResultadoQuestao } from "@/lib/tutor/types";
import type { EventoTurno } from "@/lib/tutor/fluxo";
import type { IdModelo } from "@/lib/tutor/modelos";

export class ErroApi extends Error {
  readonly codigo: string;
  readonly status: number;
  readonly pausa: Pausa | null;
  readonly nomeGuardado: boolean;

  constructor(codigo: string, mensagem: string, status: number, pausa: Pausa | null = null, nomeGuardado = false) {
    super(mensagem);
    this.name = "ErroApi";
    this.codigo = codigo;
    this.status = status;
    this.pausa = pausa;
    this.nomeGuardado = nomeGuardado;
  }
}

export function mensagemDe(erro: unknown, padrao = "Algo deu errado. Tente de novo."): string {
  return erro instanceof ErroApi ? erro.message : padrao;
}

export const EVENTO_SESSAO_EXPIRADA = "yoka-sessao-expirada";
let sessaoAvisada = false;

function conferirSessao(status: number, codigo: string) {
  if (status < 400) sessaoAvisada = false;
  if (status !== 401 || codigo !== "NAO_AUTENTICADO" || sessaoAvisada || typeof window === "undefined") return;
  sessaoAvisada = true;
  window.dispatchEvent(new Event(EVENTO_SESSAO_EXPIRADA));
}

export async function pedir<T>(url: string, init?: RequestInit): Promise<T> {
  let resposta: Response;
  try {
    resposta = await fetch(url, init);
  } catch (erro) {
    if (erro instanceof DOMException && erro.name === "AbortError") throw new ErroApi("CANCELADO", "", 499);
    throw new ErroApi("REDE", "Sem conexão com o servidor. Confira a internet e tente de novo.", 0);
  }
  if (resposta.status === 204 || resposta.status === 499) {
    if (resposta.status === 499) throw new ErroApi("CANCELADO", "", 499);
    return undefined as T;
  }
  const corpo = (await resposta.json().catch(() => null)) as
    | ({ error?: { code?: string; message?: string; nomeGuardado?: boolean } } & Record<string, unknown>)
    | null;
  conferirSessao(resposta.status, corpo?.error?.code ?? "");
  if (!resposta.ok) {
    const pausa = publicarPausa(corpo);
    throw new ErroApi(
      corpo?.error?.code ?? "INTERNO",
      corpo?.error?.message ?? "O servidor não respondeu direito. Tente de novo.",
      resposta.status,
      pausa,
      corpo?.error?.nomeGuardado === true,
    );
  }
  return corpo as T;
}

export function json(method: string, corpo: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) };
}

const rota = (id: string) => `/api/chats/${encodeURIComponent(id)}`;

type ComChat = { chat: ChatPublico };

type EventoLido = EventoTurno | { type: "delta"; text: string };

function semFalha<T>(acao: ((valor: T) => void) | undefined, valor: T) {
  try {
    acao?.(valor);
  } catch {
  }
}

async function turnoEmFluxo(
  id: string,
  input: Entrada,
  signal: AbortSignal | undefined,
  onPreview: ((texto: string) => void) | undefined,
  onEtapa?: (etapa: Etapa) => void,
): Promise<ComChat> {
  const previa = (texto: string) => onPreview?.(texto);
  let resposta: Response;
  try {
    resposta = await fetch(`${rota(id)}/turnos`, {
      ...json("POST", { input }),
      headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
      signal,
    });
  } catch (erro) {
    if (signal?.aborted || (erro instanceof DOMException && erro.name === "AbortError")) throw new ErroApi("CANCELADO", "", 499);
    throw new ErroApi("REDE", "Sem conexão com o servidor. Confira a internet e tente de novo.", 0);
  }
  if (!resposta.headers.get("content-type")?.includes("application/x-ndjson")) {
    if (resposta.status === 499) throw new ErroApi("CANCELADO", "", 499);
    const corpo = await resposta.json().catch(() => null) as ({ chat?: ChatPublico; error?: { code?: string; message?: string } }) | null;
    conferirSessao(resposta.status, corpo?.error?.code ?? "");
    if (!resposta.ok || !corpo?.chat) {
      const pausa = publicarPausa(corpo);
      throw new ErroApi(corpo?.error?.code ?? "INTERNO", corpo?.error?.message ?? "O servidor não concluiu a resposta.", resposta.status, pausa);
    }
    return { chat: corpo.chat };
  }
  conferirSessao(resposta.status, "");
  if (!resposta.body) throw new ErroApi("INTERNO", "O fluxo da resposta veio vazio.", 502);

  const leitor = resposta.body.getReader();
  const decodificar = new TextDecoder();
  let buffer = "";
  let final: ChatPublico | null = null;
  let acumulado = "";
  const linha = (bruta: string) => {
    if (!bruta.trim()) return;
    let evento: EventoLido;
    try {
      evento = JSON.parse(bruta) as EventoLido;
    } catch {
      throw new ErroApi("INTERNO", "O formato da resposta veio incompleto.", 502);
    }
    if (!evento || typeof evento !== "object") return;
    if (evento.type === "preview" && typeof evento.text === "string") {
      acumulado = evento.text;
      previa(acumulado);
    } else if (evento.type === "delta" && typeof evento.text === "string") {
      acumulado += evento.text;
      previa(acumulado);
    } else if (evento.type === "reset") {
      acumulado = "";
      previa("");
    } else if (evento.type === "etapa") {
      const etapa = etapaValida(evento.etapa);
      if (etapa) semFalha(onEtapa, etapa);
    }
    else if (evento.type === "final" && evento.chat) final = evento.chat;
    else if (evento.type === "error") {
      if (!evento.error || typeof evento.error.code !== "string" || typeof evento.error.message !== "string") {
        throw new ErroApi("INTERNO", "O formato da resposta veio incompleto.", 502);
      }
      const pausa = publicarPausa({ error: evento.error });
      throw new ErroApi(evento.error.code, evento.error.message, evento.status, pausa, evento.error.nomeGuardado === true);
    }
  };
  try {
    while (true) {
      const { done, value } = await leitor.read();
      buffer += decodificar.decode(value, { stream: !done });
      let quebra = buffer.indexOf("\n");
      while (quebra >= 0) {
        linha(buffer.slice(0, quebra));
        buffer = buffer.slice(quebra + 1);
        quebra = buffer.indexOf("\n");
      }
      if (buffer.length > 16_000_000) throw new ErroApi("INTERNO", "A resposta ficou grande demais.", 502);
      if (done) break;
    }
    linha(buffer);
    if (!final) throw new ErroApi("INTERNO", "A resposta terminou antes de concluir.", 502);
    return { chat: final };
  } catch (erro) {
    previa("");
    await leitor.cancel().catch(() => {});
    if (erro instanceof ErroApi) throw erro;
    if (signal?.aborted || (erro instanceof DOMException && erro.name === "AbortError")) throw new ErroApi("CANCELADO", "", 499);
    throw new ErroApi("REDE", "A conexão caiu antes da resposta terminar. Tente de novo.", 0);
  } finally {
    leitor.releaseLock();
  }
}

export const api = {
  criarChat: () => pedir<ComChat>("/api/chats", { method: "POST" }),
  lerChat: (id: string) => pedir<ComChat>(rota(id), { cache: "no-store" }),
  renomearChat: (id: string, title: string) => pedir<ComChat>(rota(id), json("PATCH", { title })),
  apagarChat: (id: string) => pedir<void>(rota(id), { method: "DELETE" }),
  esquecerMemoria: (id: string) => pedir<ComChat>(`${rota(id)}/memoria`, { method: "DELETE" }),
  excluirConta: () => pedir<void>("/api/conta", { method: "DELETE" }),
  turno: (
    id: string,
    input: Entrada,
    signal?: AbortSignal,
    onPreview?: (texto: string) => void,
    onEtapa?: (etapa: Etapa) => void,
  ) =>
    onPreview || onEtapa ? turnoEmFluxo(id, input, signal, onPreview, onEtapa)
      : pedir<ComChat>(`${rota(id)}/turnos`, { ...json("POST", { input }), signal }),
  salvarDesenho: (id: string, alvo: string, tracos: Traco[]) =>
    pedir<void>(`${rota(id)}/desenhos/${encodeURIComponent(alvo)}`, json("PUT", { tracos })),
  adicionarNo: (id: string, title: string, parentId: string | null) =>
    pedir<ComChat>(`${rota(id)}/nos`, json("POST", { title, parentId })),
  removerNo: (id: string, noId: string) =>
    pedir<ComChat>(`${rota(id)}/nos/${encodeURIComponent(noId)}`, { method: "DELETE" }),
  responderCartao: (id: string, cartaoId: string, resultado: "acertei" | "errei") =>
    pedir<ComChat>(`${rota(id)}/cartoes/${encodeURIComponent(cartaoId)}`, json("PATCH", { resultado })),
  entregarDesafio: (id: string, desafioId: string, respostas: { id: string; key?: string }[]) =>
    pedir<ComChat>(`${rota(id)}/desafios/${encodeURIComponent(desafioId)}/tentativa`, json("POST", { respostas })),
  criarSalaDesafio: (id: string, desafioId: string) =>
    pedir<{ codigo: string; url: string }>(`${rota(id)}/desafios/${encodeURIComponent(desafioId)}/sala`, { method: "POST" }),
  lerControleSalaDesafio: (id: string, desafioId: string) =>
    pedir<{ codigo: string | null; url: string | null; estado?: EstadoSalaPublica }>(`${rota(id)}/desafios/${encodeURIComponent(desafioId)}/sala`),
  controlarSalaDesafio: (id: string, desafioId: string, acao: "iniciar" | "revelar" | "proxima" | "encerrar", revisao: number) =>
    pedir<{ estado: EstadoSalaPublica }>(`${rota(id)}/desafios/${encodeURIComponent(desafioId)}/sala`, json("PATCH", { acao, revisao })),
  lerSalaDesafio: (codigo: string) =>
    pedir<EstadoSalaPublica>(`/api/desafios/salas/${encodeURIComponent(codigo)}`),
  entrarSalaDesafio: (codigo: string) =>
    pedir<EstadoSalaPublica>(`/api/desafios/salas/${encodeURIComponent(codigo)}`, json("POST", { acao: "entrar" })),
  responderSalaDesafio: (codigo: string, indice: number, revisao: number, key: string) =>
    pedir<EstadoSalaPublica>(`/api/desafios/salas/${encodeURIComponent(codigo)}`, json("POST", { acao: "responder", indice, revisao, key })),
  lerLinkProva: (id: string, provaId: string) =>
    pedir<{ ativo: boolean; criadoEm?: string; expiraEm?: string; tentativas: TentativaProva[] }>(
      `${rota(id)}/provas/${encodeURIComponent(provaId)}/link`,
    ),
  criarLinkProva: (id: string, provaId: string) =>
    pedir<{ url: string; expiraEm: string; tentativas: TentativaProva[] }>(`${rota(id)}/provas/${encodeURIComponent(provaId)}/link`, { method: "POST" }),
  revogarLinkProva: (id: string, provaId: string) =>
    pedir<void>(`${rota(id)}/provas/${encodeURIComponent(provaId)}/link`, { method: "DELETE" }),
  lerProvaPublica: (token: string) =>
    pedir<{ titulo: string; createdAt: string; items: ItemProva[]; aberta: boolean }>(
      `/api/provas/links/${encodeURIComponent(token)}`,
    ),
  entregarProvaPublica: (token: string, respostas: Resposta[]) =>
    pedir<{ score: number; itens: number; resultados: ResultadoQuestao[] }>(
      `/api/provas/links/${encodeURIComponent(token)}`,
      json("POST", { respostas }),
    ),
  transcrever: (audio: Blob, signal?: AbortSignal) => {
    const corpo = new FormData();
    corpo.set("audio", audio, audio.type === "audio/wav" ? "fala.wav" : "fala.webm");
    return pedir<{ texto: string }>("/api/voz/transcrever", { method: "POST", body: corpo, signal });
  },
  falar: async (texto: string, signal?: AbortSignal): Promise<Blob> => {
    let resposta: Response | null;
    try {
      resposta = await fetch("/api/voz/falar", { ...json("POST", { texto }), signal });
    } catch (erro) {
      if (erro instanceof DOMException && erro.name === "AbortError") throw new ErroApi("CANCELADO", "", 499);
      resposta = null;
    }
    if (!resposta) throw new ErroApi("REDE", "Sem conexão com o servidor.", 0);
    if (resposta.status === 499) throw new ErroApi("CANCELADO", "", 499);
    if (!resposta.ok) {
      const corpo = (await resposta.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
      conferirSessao(resposta.status, corpo?.error?.code ?? "");
      const pausa = publicarPausa(corpo);
      throw new ErroApi(corpo?.error?.code ?? "VOZ_INDISPONIVEL", corpo?.error?.message ?? "A leitura falhou.", resposta.status, pausa);
    }
    return resposta.blob();
  },
  salvarPerfil: (perfil: Partial<Perfil>) => pedir<{ perfil: Perfil }>("/api/perfil", json("PATCH", perfil)),
  escolherModelo: async (id: IdModelo): Promise<{ modelo: IdModelo }> => {
    const { perfil } = await pedir<{ perfil: Perfil }>("/api/perfil", json("PATCH", { modelo: id }));
    return { modelo: perfil.modelo ?? id };
  },
  lembreteRotina: () => pedir<{ enviado: boolean }>("/api/rotina/lembrete", { method: "POST" }),
  enviarFoto: (foto: Blob) => {
    const corpo = new FormData();
    corpo.set("foto", foto, "perfil.jpg");
    return pedir<{ perfil: Perfil }>("/api/perfil/foto", { method: "POST", body: corpo });
  },
};
