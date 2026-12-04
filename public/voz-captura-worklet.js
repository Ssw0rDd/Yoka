// Processa o microfone fora da thread da interface e manda blocos PCM ao turno.
class CapturaVoz extends AudioWorkletProcessor {
  constructor() {
    super();
    this.bloco = new Float32Array(512);
    this.usado = 0;
    this.port.onmessage = (evento) => {
      if (!evento.data?.esvaziar) return;
      this.enviar();
      this.port.postMessage({ vazio: true });
    };
  }

  enviar() {
    if (!this.usado) return;
    const audio = this.bloco.slice(0, this.usado);
    this.port.postMessage(audio, [audio.buffer]);
    this.usado = 0;
  }

  process(entradas, saidas) {
    const canal = entradas[0]?.[0];
    if (canal) {
      for (const amostra of canal) {
        this.bloco[this.usado++] = amostra;
        if (this.usado === this.bloco.length) this.enviar();
      }
    }
    // O nó precisa estar no grafo para rodar, mas nunca reproduz o microfone.
    saidas[0]?.[0]?.fill(0);
    return true;
  }
}

registerProcessor("voz-captura", CapturaVoz);
