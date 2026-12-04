// Captura do microfone na conversa por voz: reamostra para 16 kHz mono e entrega cada turno em WAV.
const TAXA_SAIDA = 16_000;
const MAX_AMOSTRAS = TAXA_SAIDA * 60;
// Enquanto a Yoka fala, guarda o último 1,2 s: se a pessoa interromper, o começo da fala não se perde.
const RESERVA_AMOSTRAS = TAXA_SAIDA * 1.2;

function wav(pedacos: Int16Array[], total: number): Blob {
  const bytes = new ArrayBuffer(44 + total * 2);
  const vista = new DataView(bytes);
  const texto = (offset: number, valor: string) => {
    for (let i = 0; i < valor.length; i += 1) vista.setUint8(offset + i, valor.charCodeAt(i));
  };
  texto(0, "RIFF");
  vista.setUint32(4, 36 + total * 2, true);
  texto(8, "WAVE");
  texto(12, "fmt ");
  vista.setUint32(16, 16, true);
  vista.setUint16(20, 1, true);
  vista.setUint16(22, 1, true);
  vista.setUint32(24, TAXA_SAIDA, true);
  vista.setUint32(28, TAXA_SAIDA * 2, true);
  vista.setUint16(32, 2, true);
  vista.setUint16(34, 16, true);
  texto(36, "data");
  vista.setUint32(40, total * 2, true);
  let posicao = 44;
  for (const pedaco of pedacos) {
    for (const amostra of pedaco) {
      vista.setInt16(posicao, amostra, true);
      posicao += 2;
    }
  }
  return new Blob([bytes], { type: "audio/wav" });
}

// Captura PCM em vez de recortar pedaços intermediários de WebM: cada turno
// termina como um WAV válido, inclusive quando começou antes do corte da IA.
export class CapturaContinua {
  // descartar: ignora o áudio. reserva: janela curta enquanto a Yoka fala. fala: grava o turno (até 60 s).
  private modo: "descartar" | "reserva" | "fala" = "descartar";
  private reserva: Int16Array[] = [];
  private tamanhoReserva = 0;
  private fala: Int16Array[] = [];
  private tamanhoFala = 0;
  private fase = 0;
  private soma = 0;
  private contagem = 0;
  private fechada = false;
  private desligar: (() => void) | null = null;
  private esvaziar: (() => Promise<void>) | null = null;
  private readonly taxaEntrada: number;
  private readonly agora: () => number;

  constructor(taxaEntrada: number, agora: () => number = Date.now) {
    if (taxaEntrada < TAXA_SAIDA) throw new Error("Taxa do microfone incompatível.");
    this.taxaEntrada = taxaEntrada;
    this.agora = agora;
  }

  conectar(desligar: () => void, esvaziar?: () => Promise<void>) {
    this.desligar = desligar;
    this.esvaziar = esvaziar ?? null;
  }

  receber(entrada: Float32Array) {
    if (this.fechada || this.modo === "descartar") return;
    const convertidas: number[] = [];
    for (const valor of entrada) {
      this.soma += valor;
      this.contagem += 1;
      // Reamostragem simples: tira a média das amostras de entrada que cabem em cada amostra de saída.
      this.fase += TAXA_SAIDA / this.taxaEntrada;
      if (this.fase >= 1) {
        const medio = Math.max(-1, Math.min(1, this.soma / this.contagem));
        convertidas.push(Math.round(medio < 0 ? medio * 32768 : medio * 32767));
        this.soma = 0;
        this.contagem = 0;
        this.fase -= 1;
      }
    }
    if (!convertidas.length) return;
    const pedaco = Int16Array.from(convertidas);
    if (this.modo === "reserva") {
      this.reserva.push(pedaco);
      this.tamanhoReserva += pedaco.length;
      while (this.tamanhoReserva > RESERVA_AMOSTRAS) {
        const primeiro = this.reserva[0]!;
        const excedente = this.tamanhoReserva - RESERVA_AMOSTRAS;
        if (primeiro.length <= excedente) this.reserva.shift();
        else this.reserva[0] = primeiro.slice(excedente);
        this.tamanhoReserva -= Math.min(primeiro.length, excedente);
      }
    } else {
      const restante = MAX_AMOSTRAS - this.tamanhoFala;
      if (restante <= 0) return;
      const aceito = pedaco.length > restante ? pedaco.slice(0, restante) : pedaco;
      this.fala.push(aceito);
      this.tamanhoFala += aceito.length;
    }
  }

  reservar() {
    this.reserva = [];
    this.tamanhoReserva = 0;
    this.fala = [];
    this.tamanhoFala = 0;
    this.modo = "reserva";
  }

  escutar() {
    this.reserva = [];
    this.tamanhoReserva = 0;
    this.fala = [];
    this.tamanhoFala = 0;
    this.modo = "fala";
  }

  // Começa o turno com o trecho da reserva desde que o som subiu, mais 250 ms de folga.
  interromper(altoDesde = this.agora()) {
    const janela = Math.min(1200, Math.max(0, this.agora() - altoDesde) + 250);
    let faltam = Math.min(this.tamanhoReserva, Math.ceil(janela * TAXA_SAIDA / 1000));
    const inicio: Int16Array[] = [];
    for (let i = this.reserva.length - 1; i >= 0 && faltam > 0; i -= 1) {
      const pedaco = this.reserva[i]!;
      const parte = pedaco.slice(Math.max(0, pedaco.length - faltam));
      inicio.unshift(parte);
      faltam -= parte.length;
    }
    this.fala = inicio;
    this.tamanhoFala = inicio.reduce((soma, pedaco) => soma + pedaco.length, 0);
    this.reserva = [];
    this.tamanhoReserva = 0;
    this.modo = "fala";
  }

  // Espera o worklet entregar o que ainda estava no buffer antes de fechar o WAV.
  async terminar(): Promise<Blob> {
    await this.esvaziar?.();
    const audio = wav(this.fala, this.tamanhoFala);
    this.fala = [];
    this.tamanhoFala = 0;
    this.modo = "descartar";
    return audio;
  }

  fechar() {
    if (this.fechada) return;
    this.fechada = true;
    this.desligar?.();
    this.desligar = null;
    this.esvaziar = null;
    this.reserva = [];
    this.tamanhoReserva = 0;
    this.fala = [];
    this.tamanhoFala = 0;
  }
}

export async function ligarCaptura(contexto: AudioContext, fonte: MediaStreamAudioSourceNode): Promise<CapturaContinua> {
  const captura = new CapturaContinua(contexto.sampleRate);
  if (contexto.audioWorklet && typeof AudioWorkletNode !== "undefined") {
    try {
      await contexto.audioWorklet.addModule("/voz-captura-worklet.js");
      const no = new AudioWorkletNode(contexto, "voz-captura");
      const pendentes: Array<() => void> = [];
      no.port.onmessage = (evento: MessageEvent<Float32Array | { vazio: true }>) => {
        if (evento.data instanceof Float32Array) captura.receber(evento.data);
        else pendentes.shift()?.();
      };
      fonte.connect(no);
      no.connect(contexto.destination); // A saída do processador é sempre silêncio.
      captura.conectar(
        () => {
          pendentes.splice(0).forEach((resolver) => resolver());
          no.port.onmessage = null;
          no.disconnect();
          fonte.disconnect(no);
        },
        () => new Promise<void>((resolver) => {
          pendentes.push(resolver);
          no.port.postMessage({ esvaziar: true });
        }),
      );
      return captura;
    } catch {
      // Navegadores sem worklet continuam com a captura pela API clássica.
    }
  }
  const no = contexto.createScriptProcessor(2048, 1, 1);
  no.onaudioprocess = (evento) => {
    captura.receber(evento.inputBuffer.getChannelData(0));
    evento.outputBuffer.getChannelData(0).fill(0);
  };
  fonte.connect(no);
  no.connect(contexto.destination);
  captura.conectar(() => {
    no.onaudioprocess = null;
    no.disconnect();
    fonte.disconnect(no);
  });
  return captura;
}
