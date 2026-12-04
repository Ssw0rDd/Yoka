// Transcrição e fala pelos provedores externos (Fish e ElevenLabs). Roda no servidor, com as chaves do ambiente.
import { comReserva } from "./reserva";
import { paraProvedor, semExpressoes } from "./expressao";
import { falaComTeto, TETO_FALA } from "./fala";
import { Cancelado, ehCancelado, sinalComPrazo } from "@/lib/tutor/cancelamento";

const PRAZO_VOZ_MS = 45_000;

// Duas tentativas por provedor, com meio segundo entre elas, antes de passar para o próximo.
async function tentarDuas(passo: () => Promise<string>) {
  let ultimo: unknown;
  for (let vez = 0; vez < 2; vez += 1) {
    try {
      const texto = (await passo()).replace(/\s+/g, " ").trim();
      if (texto) return texto;
      ultimo = new Error("A transcrição voltou vazia.");
    } catch (erro) {
      if (ehCancelado(erro)) throw erro;
      ultimo = erro;
      console.warn("[voz]", erro instanceof Error ? erro.message.slice(0, 160) : erro);
    }
    if (vez === 0) await new Promise((resolver) => setTimeout(resolver, 500));
  }
  throw ultimo instanceof Error ? ultimo : new Error("Falha na voz.");
}

export async function transcreverAudio(audio: Uint8Array, mime: string, signal?: AbortSignal) {
  if (signal?.aborted) throw new Cancelado();
  const passos = [];
  if (process.env.FISH_API_KEY) passos.push(() => tentarDuas(() => fishTexto(audio, mime, signal)));
  if (process.env.ELEVENLABS_API_KEY) passos.push(() => tentarDuas(() => elevenTexto(audio, mime, signal)));
  return comReserva(passos);
}

// A fala chega com as marcas neutras de expressão (lib/voz/expressao.ts). Cada provedor recebe a
// tradução dele: Fish S2 com [whisper], [emphasis]...; ElevenLabs com [whispers] e ênfase em CAIXA ALTA.
// Marca desconhecida nunca sai daqui (limparExpressoes tira antes de traduzir).
export async function falarTexto(texto: string, signal?: AbortSignal) {
  if (signal?.aborted) throw new Cancelado();
  const fala = falaComTeto(texto, TETO_FALA);
  if (!semExpressoes(fala)) throw new Error("Não há texto para ler.");
  if (process.env.FISH_API_KEY) {
    try {
      return await fishAudio(paraProvedor(fala, "fish"), signal);
    } catch (erro) {
      if (ehCancelado(erro) || signal?.aborted) throw new Cancelado();
      // Só cai para a ElevenLabs quando ela está configurada.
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
  const prazo = sinalComPrazo(PRAZO_VOZ_MS, signal);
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
    if (!resposta.ok) throw new Error(`Fish ${resposta.status}`);
    const json = (await resposta.json()) as { text?: string };
    return json.text ?? "";
  } catch (erro) {
    if (ehCancelado(erro) || signal?.aborted) throw new Cancelado();
    throw erro;
  } finally {
    prazo.parar();
  }
}

async function fishAudio(texto: string, signal?: AbortSignal) {
  const voz = process.env.FISH_VOICE_ID;
  const prazo = sinalComPrazo(PRAZO_VOZ_MS, signal);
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
    if (!resposta.ok) throw new Error(`Fish ${resposta.status}`);
    return resposta.arrayBuffer();
  } catch (erro) {
    if (ehCancelado(erro) || signal?.aborted) throw new Cancelado();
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
  const prazo = sinalComPrazo(PRAZO_VOZ_MS, signal);
  try {
    const resposta = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
      method: "POST",
      headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY ?? "" },
      body: corpo,
      signal: prazo.signal,
    });
    if (signal?.aborted) throw new Cancelado();
    if (!resposta.ok) throw new Error(`ElevenLabs ${resposta.status}`);
    const json = (await resposta.json()) as { text?: string };
    return json.text ?? "";
  } catch (erro) {
    if (ehCancelado(erro) || signal?.aborted) throw new Cancelado();
    throw erro;
  } finally {
    prazo.parar();
  }
}

async function elevenAudio(texto: string, signal?: AbortSignal) {
  const voz = process.env.ELEVENLABS_VOICE_ID;
  const prazo = sinalComPrazo(PRAZO_VOZ_MS, signal);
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
    if (!resposta.ok) throw new Error(`ElevenLabs ${resposta.status}`);
    return resposta.arrayBuffer();
  } catch (erro) {
    if (ehCancelado(erro) || signal?.aborted) throw new Cancelado();
    throw erro;
  } finally {
    prazo.parar();
  }
}
