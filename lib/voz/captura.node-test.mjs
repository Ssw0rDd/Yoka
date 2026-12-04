import assert from "node:assert/strict";
import test from "node:test";
import { CapturaContinua, ligarCaptura } from "./captura.ts";

async function wav(blob) {
  const bytes = await blob.arrayBuffer();
  const cabecalho = new DataView(bytes);
  const assinatura = (inicio, tamanho) => String.fromCharCode(...new Uint8Array(bytes, inicio, tamanho));
  const amostras = [];
  for (let pos = 44; pos < bytes.byteLength; pos += 2) amostras.push(cabecalho.getInt16(pos, true));
  return { cabecalho, assinatura, amostras };
}

test("áudio enviado após interromper é WAV válido e contém o início da correção", async () => {
  let agora = 0;
  const captura = new CapturaContinua(16000, () => agora);
  captura.reservar();
  captura.receber(new Float32Array(16000).fill(0.1)); // som anterior
  agora = 1500;
  captura.receber(new Float32Array(8000).fill(0.5)); // "corrija" antes do corte
  agora = 2000;
  captura.interromper(1500);
  captura.receber(new Float32Array(8000).fill(0.7)); // "isso" depois do corte
  const blob = await captura.terminar();
  const audio = await wav(blob);
  assert.equal(blob.type, "audio/wav");
  assert.equal(audio.assinatura(0, 4), "RIFF");
  assert.equal(audio.assinatura(8, 4), "WAVE");
  assert.equal(audio.cabecalho.getUint32(24, true), 16000);
  assert.equal(audio.amostras.length, 20000);
  assert.ok(audio.amostras[4000] > 15000); // início da fala que antecedeu o corte
  assert.ok(audio.amostras.at(-1) > 21000);
});

test("turno normal exclui a fala anterior do tutor", async () => {
  const captura = new CapturaContinua(16000);
  captura.reservar();
  captura.receber(new Float32Array(1000).fill(0.1));
  captura.escutar();
  captura.receber(new Float32Array(1000).fill(0.5));
  const audio = await wav(await captura.terminar());
  assert.equal(audio.amostras.length, 1000);
  assert.ok(audio.amostras.every((amostra) => amostra > 15000));
});

test("gravação longa permanece abaixo do limite da rota de transcrição", async () => {
  const captura = new CapturaContinua(16000);
  captura.escutar();
  captura.receber(new Float32Array(16000 * 65).fill(0.2));
  const blob = await captura.terminar();
  assert.ok(blob.size < 4_000_000);
  assert.equal((await wav(blob)).amostras.length, 16000 * 60);
});

test("microfone de 48 kHz gera WAV mono de 16 kHz para transcrição", async () => {
  const captura = new CapturaContinua(48000);
  captura.escutar();
  captura.receber(new Float32Array(48000).fill(0.4));
  const audio = await wav(await captura.terminar());
  assert.equal(audio.cabecalho.getUint16(22, true), 1);
  assert.equal(audio.cabecalho.getUint32(24, true), 16000);
  assert.equal(audio.amostras.length, 16000);
});

test("sem AudioWorklet usa captura alternativa sem reproduzir o microfone", async () => {
  const no = { onaudioprocess: null, connect() {}, disconnect() {} };
  const fonte = { connect() {}, disconnect() {} };
  const contexto = {
    sampleRate: 16000,
    destination: {},
    createScriptProcessor() { return no; },
  };
  const captura = await ligarCaptura(contexto, fonte);
  captura.escutar();
  const saida = new Float32Array(16).fill(1);
  no.onaudioprocess({
    inputBuffer: { getChannelData: () => new Float32Array(16).fill(0.5) },
    outputBuffer: { getChannelData: () => saida },
  });
  assert.ok(saida.every((amostra) => amostra === 0));
  const audio = await wav(await captura.terminar());
  assert.equal(audio.amostras.length, 16);
  assert.ok(audio.amostras.every((amostra) => amostra > 15000));
  captura.fechar();
  assert.equal(no.onaudioprocess, null);
});
