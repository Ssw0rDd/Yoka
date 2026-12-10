import type { CampoTexto } from "./liquido-campo";
import type { Quadro } from "./liquido-fisica";
import { FRAGMENTO, VERTICE } from "./liquido-sombra";

export type Motor = {
  desenhar(quadro: Quadro, larguraCss: number, alturaCss: number): void;
  trocarTexto(campo: CampoTexto | null): void;
  liberar(): void;
};

const UNIFORMES = [
  "uRes", "uMundo", "uT", "uForca", "uAgit", "uCinza", "uCorA", "uCorB", "uCorC", "uGiro", "uGiroRuido",
  "uCentro", "uRaio", "uAtrator", "uFioA", "uFioM", "uFioT", "uBorda", "uOndas", "uTremor", "uTexto", "uTextoTam", "uCaixa",
  "uTextoCentro", "uForma", "uLiga", "uRadial",
] as const;

function compilar(gl: WebGLRenderingContext, tipo: number, fonte: string) {
  const sombreador = gl.createShader(tipo);
  if (!sombreador) return null;
  gl.shaderSource(sombreador, fonte);
  gl.compileShader(sombreador);
  if (!gl.getShaderParameter(sombreador, gl.COMPILE_STATUS)) {
    gl.deleteShader(sombreador);
    return null;
  }
  return sombreador;
}

export function criarMotor(canvas: HTMLCanvasElement): Motor | null {
  let gl: WebGLRenderingContext | null = null;
  try {
    gl = canvas.getContext("webgl", { premultipliedAlpha: true, antialias: false, alpha: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  if (!gl) return null;
  const vs = compilar(gl, gl.VERTEX_SHADER, VERTICE);
  const fs = compilar(gl, gl.FRAGMENT_SHADER, FRAGMENTO);
  const programa = vs && fs ? gl.createProgram() : null;
  if (programa && vs && fs) {
    gl.attachShader(programa, vs);
    gl.attachShader(programa, fs);
    gl.linkProgram(programa);
  }
  if (!programa || !vs || !fs || !gl.getProgramParameter(programa, gl.LINK_STATUS)) {
    if (programa) gl.deleteProgram(programa);
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return null;
  }
  const contexto = gl;
  contexto.useProgram(programa);
  const buffer = contexto.createBuffer();
  contexto.bindBuffer(contexto.ARRAY_BUFFER, buffer);
  contexto.bufferData(contexto.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), contexto.STATIC_DRAW);
  const pos = contexto.getAttribLocation(programa, "aPos");
  contexto.enableVertexAttribArray(pos);
  contexto.vertexAttribPointer(pos, 2, contexto.FLOAT, false, 0, 0);
  const u = Object.fromEntries(UNIFORMES.map((nome) => [nome, contexto.getUniformLocation(programa, nome)])) as Record<
    (typeof UNIFORMES)[number],
    WebGLUniformLocation | null
  >;

  const textura = contexto.createTexture();
  contexto.activeTexture(contexto.TEXTURE0);
  contexto.bindTexture(contexto.TEXTURE_2D, textura);
  contexto.pixelStorei(contexto.UNPACK_ALIGNMENT, 1);
  contexto.texParameteri(contexto.TEXTURE_2D, contexto.TEXTURE_MIN_FILTER, contexto.LINEAR);
  contexto.texParameteri(contexto.TEXTURE_2D, contexto.TEXTURE_MAG_FILTER, contexto.LINEAR);
  contexto.texParameteri(contexto.TEXTURE_2D, contexto.TEXTURE_WRAP_S, contexto.CLAMP_TO_EDGE);
  contexto.texParameteri(contexto.TEXTURE_2D, contexto.TEXTURE_WRAP_T, contexto.CLAMP_TO_EDGE);
  const vazio = () =>
    contexto.texImage2D(contexto.TEXTURE_2D, 0, contexto.LUMINANCE, 1, 1, 0, contexto.LUMINANCE, contexto.UNSIGNED_BYTE, new Uint8Array([255]));
  vazio();
  let tamanhoTexto: [number, number] = [1, 1];
  contexto.uniform1i(u.uTexto, 0);
  contexto.clearColor(0, 0, 0, 0);

  let escala = 1;
  let media = 1 / 60;
  let folga = 0;
  let ultimo = 0;

  return {
    trocarTexto(campo) {
      contexto.bindTexture(contexto.TEXTURE_2D, textura);
      tamanhoTexto = campo ? [campo.largura, campo.altura] : [1, 1];
      if (!campo) vazio();
      else contexto.texImage2D(contexto.TEXTURE_2D, 0, contexto.LUMINANCE, campo.largura, campo.altura, 0, contexto.LUMINANCE, contexto.UNSIGNED_BYTE, campo.dados);
    },
    desenhar(q, larguraCss, alturaCss) {
      const agora = performance.now();
      const intervalo = ultimo ? (agora - ultimo) / 1000 : 1 / 60;
      ultimo = agora;
      if (intervalo < 0.12) {
        media += (intervalo - media) * 0.06;
        if (media > 0.025 && escala > 0.5) {
          escala = Math.max(0.5, escala * 0.88);
          media = 1 / 60;
          folga = 0;
        } else if (media < 0.0185 && escala < 1) {
          folga += intervalo;
          if (folga > 2) {
            escala = Math.min(1, escala * 1.08);
            folga = 0;
          }
        } else folga = 0;
      }
      const densidade = Math.min(1.75, window.devicePixelRatio || 1) * escala;
      const largura = Math.max(1, Math.round(larguraCss * densidade));
      const altura = Math.max(1, Math.round(alturaCss * densidade));
      if (canvas.width !== largura || canvas.height !== altura) {
        canvas.width = largura;
        canvas.height = altura;
      }
      contexto.viewport(0, 0, largura, altura);
      contexto.clear(contexto.COLOR_BUFFER_BIT);
      contexto.uniform2f(u.uRes, largura, altura);
      contexto.uniform1f(u.uMundo, (q.mundoPorPx * larguraCss) / largura);
      contexto.uniform1f(u.uT, q.t);
      contexto.uniform1f(u.uForca, q.forca);
      contexto.uniform1f(u.uAgit, q.agit);
      contexto.uniform1f(u.uCinza, q.cinza);
      contexto.uniform3fv(u.uCorA, q.cores[0]);
      contexto.uniform3fv(u.uCorB, q.cores[1]);
      contexto.uniform3fv(u.uCorC, q.cores[2]);
      contexto.uniformMatrix3fv(u.uGiro, false, q.giro);
      contexto.uniformMatrix3fv(u.uGiroRuido, false, q.giroRuido);
      contexto.uniform3fv(u.uCentro, q.centro);
      contexto.uniform1f(u.uRaio, q.raio);
      contexto.uniform4fv(u.uAtrator, q.atrator);
      contexto.uniform4fv(u.uFioA, q.fioA);
      contexto.uniform4fv(u.uFioM, q.fioM);
      contexto.uniform4fv(u.uFioT, q.fioT);
      contexto.uniform1f(u.uBorda, 44 * densidade);
      contexto.uniform4fv(u.uOndas, q.ondas);
      contexto.uniform1f(u.uTremor, q.tremor);
      contexto.uniform2f(u.uTextoTam, tamanhoTexto[0], tamanhoTexto[1]);
      contexto.uniform4fv(u.uCaixa, q.caixa);
      contexto.uniform2fv(u.uTextoCentro, q.textoCentro);
      contexto.uniform1f(u.uForma, q.forma);
      contexto.uniform1f(u.uLiga, q.liga);
      contexto.uniform1f(u.uRadial, q.radial);
      contexto.drawArrays(contexto.TRIANGLES, 0, 6);
    },
    liberar() {
      contexto.deleteTexture(textura);
      contexto.deleteBuffer(buffer);
      contexto.deleteProgram(programa);
      contexto.deleteShader(vs);
      contexto.deleteShader(fs);
      contexto.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
