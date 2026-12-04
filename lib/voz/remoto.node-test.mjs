import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, contexto, proximo) {
    if (specifier.startsWith("@/")) {
      return proximo(new URL(`${specifier.slice(2)}.ts`, new URL("../../", import.meta.url)).href, contexto);
    }
    if (specifier.startsWith("./") && !specifier.endsWith(".ts")) {
      return proximo(new URL(`${specifier}.ts`, contexto.parentURL).href, contexto);
    }
    return proximo(specifier, contexto);
  },
});

const { transcreverAudio } = await import("./remoto.ts");

test("Fish e ElevenLabs recebem arquivo WAV com nome coerente", async () => {
  const fetchOriginal = globalThis.fetch;
  const fishOriginal = process.env.FISH_API_KEY;
  const elevenOriginal = process.env.ELEVENLABS_API_KEY;
  const recebidos = [];
  try {
    globalThis.fetch = async (_url, init) => {
      const arquivo = init.body.get(init.body.has("audio") ? "audio" : "file");
      recebidos.push({ nome: arquivo.name, tipo: arquivo.type });
      return Response.json({ text: "corrija isso" });
    };
    const audio = new Uint8Array([82, 73, 70, 70]);
    process.env.FISH_API_KEY = "teste";
    delete process.env.ELEVENLABS_API_KEY;
    assert.equal(await transcreverAudio(audio, "audio/wav"), "corrija isso");
    delete process.env.FISH_API_KEY;
    process.env.ELEVENLABS_API_KEY = "teste";
    assert.equal(await transcreverAudio(audio, "audio/wav"), "corrija isso");
    assert.deepEqual(recebidos, [
      { nome: "fala.wav", tipo: "audio/wav" },
      { nome: "fala.wav", tipo: "audio/wav" },
    ]);
  } finally {
    globalThis.fetch = fetchOriginal;
    if (fishOriginal === undefined) delete process.env.FISH_API_KEY;
    else process.env.FISH_API_KEY = fishOriginal;
    if (elevenOriginal === undefined) delete process.env.ELEVENLABS_API_KEY;
    else process.env.ELEVENLABS_API_KEY = elevenOriginal;
  }
});
