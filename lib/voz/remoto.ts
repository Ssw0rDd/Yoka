import { comReserva, SemFala } from "./reserva";
import { semRuido } from "./transcricao";
import { paraProvedor, semExpressoes } from "./expressao";
import { falaComTeto, TETO_FALA } from "./fala";
import { Cancelado, ehCancelado, sinalComPrazo } from "@/lib/tutor/cancelamento";

const PRAZO_FALA_MS = 15_000;
const PRAZO_TRANSCRICAO_MS = 25_000;

export class PrazoVoz extends Error {
  constructor(provedor: string) {
    super(`${provedor} passou do prazo.`);
    this.name = "PrazoVoz";
  }
}

class FalhaProvedor extends Error {
  readonly status: number;
  constructor(provedor: string, status: number) {
    super(`${provedor} ${status}`);
    this.status = status;
  }
}

function valeRepetir(erro: unknown) {
  if (erro instanceof FalhaProvedor) return erro.status >= 500;
  return erro instanceof TypeError;
}

async function tentarDuas(passo: () => Promise<string>): Promise<string> {
  for (let vez = 0; ; vez += 1) {
    let bruto: string;
    try {
      bruto = (await passo()).replace(/\s+/g, " ").trim();
    } catch (erro) {
      if (ehCancelado(erro)) throw erro;
      console.warn("[voz]", erro instanceof Error ? erro.message.slice(0, 160) : erro);
      if (vez > 0 || !valeRepetir(erro)) throw erro;
      await new Promise((resolver) => setTimeout(resolver, 500));
      continue;
    }
    const texto = semRuido(bruto);
    if (texto) return texto;
    if (bruto) throw new SemFala();
    throw new Error("A transcrição voltou vazia.");
  }
}

export async function transcreverAudio(audio: Uint8Array, mime: string, signal?: AbortSignal) {
  if (signal?.aborted) throw new Cancelado();
  const passos = [];
  if (process.env.FISH_API_KEY) passos.push(() => tentarDuas(() => fishTexto(audio, mime, signal)));
  if (process.env.ELEVENLABS_API_KEY) passos.push(() => tentarDuas(() => elevenTexto(audio, mime, signal)));
  return comReserva(passos);
}

export async function falarTexto(texto: string, signal?: AbortSignal) {
  if (signal?.aborted) throw new Cancelado();
  const fala = falaComTeto(texto, TETO_FALA);
  if (!semExpressoes(fala)) throw new Error("Não há texto para ler.");
  if (process.env.FISH_API_KEY) {
    try {
      return await fishAudio(paraProvedor(fala, "fish"), signal);
    } catch (erro) {
      if (ehCancelado(erro) || signal?.aborted) throw new Cancelado();
      if (!process.env.ELEVENLABS_API_KEY || !process.env.ELEVENLABS_VOICE_ID) throw new Error("Fish falhou");
    }
  }
  if (signal?.aborted) throw new Cancelado();
  if (process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_VOICE_ID) {
    return elevenAudio(paraProvedor(fala, "eleven"), signal);
  }
  throw new Error("A voz não está configurada.");
}

async function fishTexto(audio: Uint8Array, mime: string, signal?: AbortSignal) {
  const corpo = new FormData();
  const bytes = Uint8Array.from(audio);
  corpo.set("audio", new Blob([bytes.buffer], { type: mime || "audio/webm" }), mime === "audio/wav" ? "fala.wav" : "fala.webm");
  corpo.set("language", "pt");
  corpo.set("tag_audio_events", "false");
  corpo.set("diarize", "false");
  const prazo = sinalComPrazo(PRAZO_TRANSCRICAO_MS, signal);
  try {
    const resposta = await fetch("https://api.fish.audio/v1/asr", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.FISH_API_KEY}`,
        model: "transcribe-1-pro",
      },
      body: corpo,
      signal: prazo.signal,
    });
    if (signal?.aborted) throw new Cancelado();
    if (!resposta.ok) throw new FalhaProvedor("Fish", resposta.status);
    const json = (await resposta.json()) as { text?: string };
    return json.text ?? "";
  } catch (erro) {
    if (ehCancelado(erro) || signal?.aborted) throw new Cancelado();
    if (prazo.signal.aborted) throw new PrazoVoz("Fish");
    throw erro;
  } finally {
    prazo.parar();
  }
}

async function fishAudio(texto: string, signal?: AbortSignal) {
  const voz = process.env.FISH_VOICE_ID;
  const prazo = sinalComPrazo(PRAZO_FALA_MS, signal);
  try {
    const resposta = await fetch("https://api.fish.audio/v1/tts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.FISH_API_KEY}`,
        "Content-Type": "application/json",
        model: "s2.1-pro",
      },
      body: JSON.stringify({
        text: texto,
        language: "pt",
        format: "mp3",
        normalize: true,
        latency: "balanced",
        ...(voz ? { reference_id: voz } : {}),
      }),
      signal: prazo.signal,
    });
    if (signal?.aborted) throw new Cancelado();
    if (!resposta.ok) throw new FalhaProvedor("Fish", resposta.status);
    return resposta.arrayBuffer();
  } catch (erro) {
    if (ehCancelado(erro) || signal?.aborted) throw new Cancelado();
    if (prazo.signal.aborted) throw new PrazoVoz("Fish");
    throw erro;
  } finally {
    prazo.parar();
  }
}

async function elevenTexto(audio: Uint8Array, mime: string, signal?: AbortSignal) {
  const corpo = new FormData();
  const bytes = Uint8Array.from(audio);
  corpo.set("file", new Blob([bytes.buffer], { type: mime || "audio/webm" }), mime === "audio/wav" ? "fala.wav" : "fala.webm");
  corpo.set("model_id", "scribe_v2");
  corpo.set("language_code", "por");
  corpo.set("tag_audio_events", "false");
  const prazo = sinalComPrazo(PRAZO_TRANSCRICAO_MS, signal);
  try {
    const resposta = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
      method: "POST",
      headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY ?? "" },
      body: corpo,
      signal: prazo.signal,
    });
    if (signal?.aborted) throw new Cancelado();
    if (!resposta.ok) throw new FalhaProvedor("ElevenLabs", resposta.status);
    const json = (await resposta.json()) as { text?: string };
    return json.text ?? "";
  } catch (erro) {
    if (ehCancelado(erro) || signal?.aborted) throw new Cancelado();
    if (prazo.signal.aborted) throw new PrazoVoz("ElevenLabs");
    throw erro;
  } finally {
    prazo.parar();
  }
}

async function elevenAudio(texto: string, signal?: AbortSignal) {
  const voz = process.env.ELEVENLABS_VOICE_ID;
  const prazo = sinalComPrazo(PRAZO_FALA_MS, signal);
  try {
    const resposta = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voz}`, {
      method: "POST",
      headers: {
        "xi-api-key": process.env.ELEVENLABS_API_KEY ?? "",
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text: texto,
        model_id: "eleven_v4_turbo",
      }),
      signal: prazo.signal,
    });
    if (signal?.aborted) throw new Cancelado();
    if (!resposta.ok) throw new FalhaProvedor("ElevenLabs", resposta.status);
    return resposta.arrayBuffer();
  } catch (erro) {
    if (ehCancelado(erro) || signal?.aborted) throw new Cancelado();
    if (prazo.signal.aborted) throw new PrazoVoz("ElevenLabs");
    throw erro;
  } finally {
    prazo.parar();
  }
}
