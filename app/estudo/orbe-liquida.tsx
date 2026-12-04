"use client";

import { useEffect, useRef, useState } from "react";
import { forcaDaVoz, OrbeVoz, type FaseVoz } from "./orbe-voz";
import css from "./voz.module.css";

// Esfera líquida em 3D (WebGL): uma gota que ondula, com luz, brilho especular e borda iridescente.
// Ouvindo: lilás e calma, ondula com a sua voz. Pensando: roxa, menor e agitada.
// Falando: rosa, as ondas seguem o volume da voz da Yoka. Mudo: cinza e quieta.
// Sem WebGL ou com movimento reduzido, cai na esfera em CSS.

const VERTICE = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

// Ray marching numa esfera deformada por ruído senoidal: 64 passos no máximo, sem textura nenhuma.
const FRAGMENTO = `
precision highp float;
uniform vec2 uRes;
uniform float uT;
uniform float uForca;
uniform float uAgit;
uniform float uRaio;
uniform float uCinza;
uniform vec3 uCorA;
uniform vec3 uCorB;
uniform vec3 uCorC;

float ruido(vec3 p) {
  return sin(p.x * 1.7 + sin(p.y * 1.3 + uT * 0.7))
       * sin(p.y * 1.9 + sin(p.z * 1.1 - uT * 0.5))
       * sin(p.z * 1.5 + sin(p.x * 1.2 + uT * 0.6));
}

float mapa(vec3 p) {
  float base = length(p) - uRaio;
  float onda = ruido(p * 2.1 + vec3(0.0, uT * 0.35, 0.0));
  float fina = ruido(p * 4.4 - vec3(uT * 0.6));
  return base + onda * (0.028 + uAgit * 0.05 + uForca * 0.075) + fina * (0.006 + uForca * 0.016);
}

vec3 normalEm(vec3 p) {
  vec2 e = vec2(0.002, 0.0);
  return normalize(vec3(
    mapa(p + e.xyy) - mapa(p - e.xyy),
    mapa(p + e.yxy) - mapa(p - e.yxy),
    mapa(p + e.yyx) - mapa(p - e.yyx)));
}

void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / min(uRes.x, uRes.y);
  vec3 ro = vec3(0.0, 0.0, 3.2);
  vec3 rd = normalize(vec3(uv * 0.62, -1.6));
  float t = 0.0;
  float menor = 10.0;
  bool acertou = false;
  for (int i = 0; i < 64; i++) {
    vec3 p = ro + rd * t;
    float d = mapa(p);
    menor = min(menor, d);
    if (d < 0.001) { acertou = true; break; }
    t += d * 0.8;
    if (t > 6.0) break;
  }
  if (!acertou) {
    // Halo suave em volta da gota (cor pré-multiplicada).
    float a = exp(-max(menor, 0.0) * 9.0) * (0.22 + uForca * 0.35) * (1.0 - uCinza * 0.8);
    gl_FragColor = vec4(uCorB * a, a);
    return;
  }
  vec3 p = ro + rd * t;
  vec3 n = normalEm(p);
  vec3 luz = normalize(vec3(-0.5, 0.8, 0.6));
  float difusa = max(dot(n, luz), 0.0);
  float fresnel = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
  vec3 r = reflect(rd, n);
  float especular = pow(max(dot(r, luz), 0.0), 48.0);
  float faixa = 0.5 + 0.5 * sin(n.y * 2.5 + n.x * 1.5 + uT * 0.6 + ruido(p * 1.5) * 1.5);
  vec3 cor = mix(uCorA, uCorB, faixa);
  cor = mix(cor, uCorC, smoothstep(0.2, 1.0, 0.5 + 0.5 * r.y) * 0.35);
  cor *= 0.55 + 0.6 * difusa;
  cor += fresnel * mix(uCorC, vec3(1.0), 0.4) * 0.65;
  cor += uCorB * 0.15 * (1.0 - difusa);
  cor += especular * 1.1;
  float cinza = dot(cor, vec3(0.299, 0.587, 0.114));
  cor = mix(cor, vec3(cinza) * 0.8, uCinza);
  gl_FragColor = vec4(cor, 1.0);
}
`;

type Cor = [number, number, number];
// RGB de 0 a 1 por fase: [fundo, meio, brilho]. Batem com os roxos e rosas do tema.
const CORES: Record<FaseVoz, [Cor, Cor, Cor]> = {
  ouvindo: [[0.427, 0.157, 0.851], [0.655, 0.545, 0.98], [0.93, 0.914, 0.996]],
  pensando: [[0.298, 0.114, 0.584], [0.486, 0.227, 0.929], [0.655, 0.545, 0.98]],
  falando: [[0.745, 0.094, 0.365], [0.925, 0.282, 0.6], [0.984, 0.812, 0.91]],
};
const VELOCIDADE: Record<FaseVoz, number> = { ouvindo: 0.55, pensando: 1.8, falando: 1 };
const AGITO: Record<FaseVoz, number> = { ouvindo: 0, pensando: 0.6, falando: 0.15 };
const RAIO: Record<FaseVoz, number> = { ouvindo: 0.95, pensando: 0.8, falando: 0.95 };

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

function aproximar(atual: number, alvo: number, passo: number) {
  return atual + (alvo - atual) * passo;
}

export function OrbeLiquida({ fase, nivel, parado, mudo }: { fase: FaseVoz; nivel: number; parado: boolean; mudo: boolean }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const alvo = useRef({ fase, nivel, mudo });
  const [semWebgl, setSemWebgl] = useState(false);

  // O laço de desenho lê o alvo pelo ref; assim nível e fase mudam sem recriar o contexto WebGL.
  useEffect(() => {
    alvo.current = { fase, nivel, mudo };
  }, [fase, nivel, mudo]);

  useEffect(() => {
    if (parado) return;
    const canvas = tela.current;
    const reduzido = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const gl = !reduzido && canvas ? canvas.getContext("webgl", { premultipliedAlpha: true, antialias: true, alpha: true }) : null;
    const vs = gl ? compilar(gl, gl.VERTEX_SHADER, VERTICE) : null;
    const fs = gl ? compilar(gl, gl.FRAGMENT_SHADER, FRAGMENTO) : null;
    const programa = gl && vs && fs ? gl.createProgram() : null;
    if (gl && programa && vs && fs) {
      gl.attachShader(programa, vs);
      gl.attachShader(programa, fs);
      gl.linkProgram(programa);
    }
    if (!gl || !programa || !canvas || !gl.getProgramParameter(programa, gl.LINK_STATUS)) {
      // Troca para a esfera em CSS no próximo quadro, fora do corpo do efeito.
      const quadro = window.requestAnimationFrame(() => setSemWebgl(true));
      return () => window.cancelAnimationFrame(quadro);
    }
    gl.useProgram(programa);
    // Dois triângulos cobrindo a tela inteira; todo o desenho acontece no fragment shader.
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const pos = gl.getAttribLocation(programa, "aPos");
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
    const u = (nome: string) => gl.getUniformLocation(programa, nome);
    const uRes = u("uRes"), uT = u("uT"), uForca = u("uForca"), uAgit = u("uAgit"), uRaio = u("uRaio"), uCinza = u("uCinza");
    const uCor = [u("uCorA"), u("uCorB"), u("uCorC")];
    gl.clearColor(0, 0, 0, 0);

    // Valores suavizados a cada quadro: nada salta quando a fase muda.
    const estado = { t: 0, forca: 0, agit: 0, raio: 0.95, cinza: 0, cores: CORES.ouvindo.map((cor) => [...cor]) as Cor[] };
    let anterior = performance.now();
    let quadro = 0;
    const desenhar = (agora: number) => {
      quadro = window.requestAnimationFrame(desenhar);
      // dt limitado: ao voltar de uma aba em segundo plano a onda não dá um salto.
      const dt = Math.min(0.05, (agora - anterior) / 1000);
      anterior = agora;
      const { fase: f, nivel: n, mudo: m } = alvo.current;
      const forcaAlvo = m ? 0 : forcaDaVoz(n);
      // Sobe rápido e desce devagar, como um medidor de volume.
      estado.forca = aproximar(estado.forca, forcaAlvo, forcaAlvo > estado.forca ? 0.35 : 0.12);
      estado.agit = aproximar(estado.agit, AGITO[f], 0.05);
      estado.raio = aproximar(estado.raio, RAIO[f] * (m ? 0.88 : 1) + estado.forca * 0.06, 0.08);
      estado.cinza = aproximar(estado.cinza, m ? 1 : 0, 0.08);
      estado.t += dt * (VELOCIDADE[f] + estado.forca * 1.4) * (m ? 0.3 : 1);
      CORES[f].forEach((cor, i) => {
        for (let c = 0; c < 3; c += 1) estado.cores[i]![c] = aproximar(estado.cores[i]![c]!, cor[c]!, 0.06);
      });
      // Densidade de pixel no máximo 2: acima disso o custo do shader cresce e ninguém vê diferença.
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const largura = Math.round(canvas.clientWidth * dpr);
      const altura = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== largura || canvas.height !== altura) {
        canvas.width = largura;
        canvas.height = altura;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uT, estado.t);
      gl.uniform1f(uForca, estado.forca);
      gl.uniform1f(uAgit, estado.agit);
      gl.uniform1f(uRaio, estado.raio);
      gl.uniform1f(uCinza, estado.cinza);
      estado.cores.forEach((cor, i) => gl.uniform3f(uCor[i]!, cor[0], cor[1], cor[2]));
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };
    quadro = window.requestAnimationFrame(desenhar);
    return () => {
      window.cancelAnimationFrame(quadro);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(programa);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      // Navegador limita contextos WebGL abertos; abrir e fechar a voz várias vezes não pode vazar.
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [parado]);

  if (parado || semWebgl) return <OrbeVoz fase={fase} nivel={nivel} parado={parado} mudo={mudo} />;
  return (
    <div className={css.orbeLiquida} data-fase={fase} data-mudo={mudo}>
      <canvas ref={tela} className={css.orbeCanvas} aria-hidden="true" />
    </div>
  );
}
