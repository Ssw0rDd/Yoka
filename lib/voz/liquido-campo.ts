import { FORMAS, formaValida, TRACO_FORMA, type Forma, type IdForma } from "./formas";

export type CampoTexto = {
  tipo: "texto" | "forma";
  largura: number;
  altura: number;
  dados: Uint8Array;
  alcance: number;
  em: number;
};

export const ALCANCE = 24;
export const MARGEM = ALCANCE + 4;
const TAMANHO = 150;
const LARGURA_MAXIMA = 2048;
const FAMILIA = 'ui-rounded, "SF Pro Rounded", system-ui, "Segoe UI", Roboto, sans-serif';
const INFINITO = 1e20;

function linha(grade: Float64Array, inicio: number, passo: number, n: number, f: Float64Array, v: Int32Array, z: Float64Array) {
  for (let q = 0; q < n; q += 1) f[q] = grade[inicio + q * passo]!;
  let k = 0;
  v[0] = 0;
  z[0] = -INFINITO;
  z[1] = INFINITO;
  for (let q = 1; q < n; q += 1) {
    let s = 0;
    for (;;) {
      const r = v[k]!;
      s = (f[q]! - f[r]! + q * q - r * r) / (2 * (q - r));
      if (s > z[k]! || k === 0) break;
      k -= 1;
    }
    if (s <= z[k]!) {
      v[0] = q;
      z[0] = -INFINITO;
      z[1] = INFINITO;
      continue;
    }
    k += 1;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INFINITO;
  }
  k = 0;
  for (let q = 0; q < n; q += 1) {
    while (z[k + 1]! < q) k += 1;
    const r = v[k]!;
    grade[inicio + q * passo] = (q - r) * (q - r) + f[r]!;
  }
}

function transformar(grade: Float64Array, largura: number, altura: number) {
  const n = Math.max(largura, altura);
  const f = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < largura; x += 1) linha(grade, x, largura, altura, f, v, z);
  for (let y = 0; y < altura; y += 1) linha(grade, y * largura, 1, largura, f, v, z);
}

export function campoDeDistancia(
  alfa: ArrayLike<number>,
  largura: number,
  altura: number,
  alcance: number,
  passo = 1,
  deslocamento = 0,
): Uint8Array {
  const total = largura * altura;
  const fora = new Float64Array(total);
  const dentro = new Float64Array(total);
  for (let i = 0; i < total; i += 1) {
    const a = (alfa[i * passo + deslocamento] ?? 0) / 255;
    if (a >= 1) {
      fora[i] = 0;
      dentro[i] = INFINITO;
    } else if (a <= 0) {
      fora[i] = INFINITO;
      dentro[i] = 0;
    } else {
      const borda = 0.5 - a;
      fora[i] = borda > 0 ? borda * borda : 0;
      dentro[i] = borda < 0 ? borda * borda : 0;
    }
  }
  transformar(fora, largura, altura);
  transformar(dentro, largura, altura);
  const distancia = new Float32Array(total);
  for (let i = 0; i < total; i += 1) distancia[i] = Math.sqrt(fora[i]!) - Math.sqrt(dentro[i]!);
  suavizar(distancia, largura, altura);
  const saida = new Uint8Array(total);
  for (let i = 0; i < total; i += 1) {
    saida[i] = Math.round(Math.max(0, Math.min(255, 127.5 + (distancia[i]! / alcance) * 127.5)));
  }
  return saida;
}

function suavizar(campo: Float32Array, largura: number, altura: number) {
  const pesos = [1, 4, 6, 4, 1];
  const auxiliar = new Float32Array(campo.length);
  const passar = (de: Float32Array, para: Float32Array, horizontal: boolean) => {
    for (let y = 0; y < altura; y += 1) {
      for (let x = 0; x < largura; x += 1) {
        let soma = 0;
        for (let k = -2; k <= 2; k += 1) {
          const xx = horizontal ? Math.min(largura - 1, Math.max(0, x + k)) : x;
          const yy = horizontal ? y : Math.min(altura - 1, Math.max(0, y + k));
          soma += de[yy * largura + xx]! * pesos[k + 2]!;
        }
        para[y * largura + x] = soma / 16;
      }
    }
  };
  passar(campo, auxiliar, true);
  passar(auxiliar, campo, false);
}

export function desenharCampo(texto: string, criar: () => HTMLCanvasElement = () => document.createElement("canvas")): CampoTexto | null {
  const canvas = criar();
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || !texto.trim()) return null;
  let tamanho = TAMANHO;
  const medir = () => {
    ctx.font = `800 ${tamanho}px ${FAMILIA}`;
    const medida = ctx.measureText(texto);
    const esquerda = medida.actualBoundingBoxLeft || 0;
    const largura = Math.ceil(esquerda + (medida.actualBoundingBoxRight || medida.width));
    return { medida, esquerda, largura };
  };
  let { medida, esquerda, largura } = medir();
  if (largura + 2 * MARGEM > LARGURA_MAXIMA) {
    tamanho = Math.floor((tamanho * (LARGURA_MAXIMA - 2 * MARGEM)) / largura);
    ({ medida, esquerda, largura } = medir());
  }
  const sobe = Math.ceil(Math.max(medida.actualBoundingBoxAscent || 0, tamanho * 0.74));
  const desce = Math.ceil(Math.max(medida.actualBoundingBoxDescent || 0, tamanho * 0.2));
  const larguraTotal = Math.max(1, largura + 2 * MARGEM);
  const alturaTotal = sobe + desce + 2 * MARGEM;
  canvas.width = larguraTotal;
  canvas.height = alturaTotal;
  ctx.font = `800 ${tamanho}px ${FAMILIA}`;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#fff";
  ctx.fillText(texto, MARGEM + esquerda, MARGEM + sobe);
  const pixels = ctx.getImageData(0, 0, larguraTotal, alturaTotal).data;
  return {
    tipo: "texto",
    largura: larguraTotal,
    altura: alturaTotal,
    dados: campoDeDistancia(pixels, larguraTotal, alturaTotal, ALCANCE, 4, 3),
    alcance: ALCANCE,
    em: tamanho,
  };
}

export const LADO_FORMA = 256;

export function desenharForma(
  forma: Forma,
  criar: () => HTMLCanvasElement = () => document.createElement("canvas"),
  caminho: ((d: string) => Path2D) | null = typeof Path2D === "undefined" ? null : (d) => new Path2D(d),
): CampoTexto | null {
  if (!caminho) return null;
  const canvas = criar();
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const total = LADO_FORMA + 2 * MARGEM;
  canvas.width = total;
  canvas.height = total;
  ctx.setTransform(LADO_FORMA / 24, 0, 0, LADO_FORMA / 24, MARGEM, MARGEM);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = forma.traco ?? TRACO_FORMA;
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "#fff";
  for (const no of forma.nos) {
    const traco = caminho(no.d);
    if (no.cheio) ctx.fill(traco);
    ctx.stroke(traco);
  }
  const pixels = ctx.getImageData(0, 0, total, total).data;
  return {
    tipo: "forma",
    largura: total,
    altura: total,
    dados: campoDeDistancia(pixels, total, total, ALCANCE, 4, 3),
    alcance: ALCANCE,
    em: LADO_FORMA,
  };
}

const campos = new Map<IdForma, CampoTexto>();
const TETO_CAMPOS = 16;
const agendadas = new Set<IdForma>();

export function campoDaForma(chave: string): CampoTexto | null {
  const id = formaValida(chave);
  const forma = id ? FORMAS.get(id) : undefined;
  if (!id || !forma) return null;
  const pronto = campos.get(id);
  if (pronto) return pronto;
  const campo = desenharForma(forma);
  if (!campo) return null;
  if (campos.size >= TETO_CAMPOS) campos.delete(campos.keys().next().value!);
  campos.set(id, campo);
  return campo;
}

export function prepararForma(chave: string) {
  const id = formaValida(chave);
  if (!id || campos.has(id) || agendadas.has(id) || typeof window === "undefined") return;
  agendadas.add(id);
  const desenhar = () => {
    agendadas.delete(id);
    campoDaForma(id);
  };
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(desenhar, { timeout: 400 });
  else window.setTimeout(desenhar, 0);
}
