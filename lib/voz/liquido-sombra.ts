import { CAMERA } from "./liquido-fisica";

export const VERTICE = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export const FRAGMENTO = `
precision highp float;

uniform vec2 uRes;
uniform float uMundo;
uniform float uT;
uniform float uForca;
uniform float uAgit;
uniform float uCinza;
uniform vec3 uCorA;
uniform vec3 uCorB;
uniform vec3 uCorC;
uniform mat3 uGiro;
uniform mat3 uGiroRuido;
uniform vec3 uCentro;
uniform float uRaio;
uniform vec4 uAtrator;
uniform vec4 uFioA;
uniform vec4 uFioM;
uniform vec4 uFioT;
uniform float uBorda;
uniform vec4 uOndas[4];
uniform float uTremor;
uniform sampler2D uTexto;
uniform vec2 uTextoTam;
uniform vec4 uCaixa;
uniform vec2 uTextoCentro;
uniform float uForma;
uniform float uLiga;
uniform float uRadial;

const float CAMERA = ${CAMERA.toFixed(1)};
float gSuave = 0.0;

float ruido(vec3 p) {
  return sin(p.x * 1.7 + sin(p.y * 1.3 + uT * 0.7))
       * sin(p.y * 1.9 + sin(p.z * 1.1 - uT * 0.5))
       * sin(p.z * 1.5 + sin(p.x * 1.2 + uT * 0.6));
}

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

float gotaEm(vec3 q) {
  vec3 c = q - uCentro;
  c.y *= 1.0 + uTremor * 0.12;
  c.xz *= 1.0 - uTremor * 0.06;
  float d = length(c) - uRaio;
  float escala = uRaio / 0.95;
  vec3 g = uGiroRuido * (c / escala);
  float onda = ruido(g * 2.1 + vec3(0.0, uT * 0.35, 0.0));
  float fina = ruido(g * 4.4 - vec3(uT * 0.6));
  return d + (onda * (0.028 + uAgit * 0.05 + uForca * 0.075) + fina * (0.006 + uForca * 0.016) * escala) * escala;
}

float coneRedondo(vec3 p, vec4 a, vec4 b) {
  vec3 ba = b.xyz - a.xyz;
  float l2 = dot(ba, ba);
  float rr = a.w - b.w;
  float a2 = l2 - rr * rr;
  if (a2 < 1e-5) return min(length(p - a.xyz) - a.w, length(p - b.xyz) - b.w);
  float il2 = 1.0 / l2;
  vec3 pa = p - a.xyz;
  float y = dot(pa, ba);
  float z = y - l2;
  vec3 xv = pa * l2 - ba * y;
  float x2 = dot(xv, xv);
  float y2 = y * y * l2;
  float z2 = z * z * l2;
  float k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - b.w;
  if (sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - a.w;
  return (sqrt(x2 * a2 * il2) + y * rr) * il2 - a.w;
}

float fio(vec3 p) {
  return smin(coneRedondo(p, uFioA, uFioM), coneRedondo(p, uFioM, uFioT), 0.06);
}

float campoCubico(vec2 uv) {
  vec2 st = uv * uTextoTam - 0.5;
  vec2 i = floor(st);
  vec2 f = st - i;
  vec2 f2 = f * f;
  vec2 f3 = f2 * f;
  vec2 w0 = (-f3 + 3.0 * f2 - 3.0 * f + 1.0) / 6.0;
  vec2 w1 = (3.0 * f3 - 6.0 * f2 + 4.0) / 6.0;
  vec2 w2 = (-3.0 * f3 + 3.0 * f2 + 3.0 * f + 1.0) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 g0 = w0 + w1;
  vec2 g1 = w2 + w3;
  vec2 h0 = (i - 0.5 + w1 / g0) / uTextoTam;
  vec2 h1 = (i + 1.5 + w3 / g1) / uTextoTam;
  float a = texture2D(uTexto, vec2(h0.x, h0.y)).r;
  float b = texture2D(uTexto, vec2(h1.x, h0.y)).r;
  float c = texture2D(uTexto, vec2(h0.x, h1.y)).r;
  float d = texture2D(uTexto, vec2(h1.x, h1.y)).r;
  return g0.y * (g0.x * a + g1.x * b) + g1.y * (g0.x * c + g1.x * d);
}

float textoEm(vec3 q) {
  vec2 r = q.xy - uTextoCentro;
  vec2 uv = clamp(vec2(r.x / (2.0 * uCaixa.x) + 0.5, 0.5 - r.y / (2.0 * uCaixa.y)), 0.0, 1.0);
  float d = ((gSuave > 0.5 ? campoCubico(uv) : texture2D(uTexto, uv).r) - 0.5) * 2.0 * uCaixa.w;
  vec2 fora = max(abs(r) - uCaixa.xy, 0.0);
  float longe = length(fora);
  if (longe > 0.0) d = length(vec2(longe, max(d, 0.0)));
  float raio = mix(abs(r.x), length(r), uRadial);
  float ate = mix(uCaixa.x, length(uCaixa.xy), uRadial);
  float frente = uForma * (ate + 1.0) * 1.25 - raio;
  d += (1.0 - clamp(frente / 1.8, 0.0, 1.0)) * 0.2;
  float z = abs(q.z) - uCaixa.z;
  return -smin(-d, -z, uCaixa.z * 1.2);
}

float cena(vec3 p) {
  vec3 q = uGiro * p;
  float d = gotaEm(q);
  if (uForma > 0.002) {
    float t = textoEm(q) + ruido(q * 3.1 + vec3(uT * 0.45)) * 0.01;
    d = smin(d, t, uLiga * (0.25 + 0.75 * smoothstep(uCaixa.w, uCaixa.w * 0.4, t)));
  }
  if (uFioT.w > 0.001) d = smin(d, fio(p), 0.08 + uFioT.w * 0.8);
  vec3 a = p - uAtrator.xyz;
  d -= uAtrator.w * exp(-dot(a, a) * 7.0);
  for (int i = 0; i < 4; i++) {
    vec4 o = uOndas[i];
    if (o.w >= 0.0) {
      float frente = length(p - o.xyz) - o.w * 1.4;
      d += 0.022 * sin(frente * 20.0) * exp(-frente * frente * 10.0) * exp(-o.w * 2.0);
    }
  }
  return d;
}

vec3 normalEm(vec3 p) {
  const vec2 k = vec2(1.0, -1.0);
  const float h = 0.004;
  return normalize(k.xyy * cena(p + k.xyy * h) + k.yyx * cena(p + k.yyx * h)
                 + k.yxy * cena(p + k.yxy * h) + k.xxx * cena(p + k.xxx * h));
}

float oclusao(vec3 p, vec3 n) {
  float o = 0.0;
  float peso = 1.0;
  for (int i = 1; i <= 3; i++) {
    float h = 0.05 * float(i);
    o += (h - cena(p + n * h)) * peso;
    peso *= 0.55;
  }
  return clamp(1.0 - o * 2.5, 0.0, 1.0);
}

vec3 ambiente(vec3 r) {
  vec3 c = mix(uCorA * 0.1, uCorB * 0.4, smoothstep(-0.3, 0.9, r.y));
  vec2 a = (r.xy - vec2(-0.45, 0.6)) * vec2(1.0, 1.8);
  c += smoothstep(0.34, 0.04, length(a)) * 0.95;
  vec2 b = (r.xy - vec2(0.65, 0.12)) * vec2(2.4, 1.0);
  c += smoothstep(0.3, 0.0, length(b)) * uCorC * 0.55;
  c += smoothstep(0.6, 1.0, -r.y) * uCorB * 0.2;
  c += smoothstep(0.6, 0.0, length(r.xy - vec2(-0.15, 0.3))) * uCorC * 0.22;
  return c;
}

vec3 sombrear(vec3 p, vec3 rd) {
  vec3 n = normalEm(p);
  vec3 luz = normalize(vec3(-0.5, 0.8, 0.6));
  float nl = dot(n, luz);
  float nv = clamp(dot(n, -rd), 0.0, 1.0);
  float fres = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  vec3 r = reflect(rd, n);
  vec3 ns = uGiroRuido * (uGiro * n);
  float faixa = 0.5 + 0.5 * sin(ns.y * 2.5 + ns.x * 1.5 + uT * 0.6 + ruido(uGiro * p * 1.5) * 1.5);
  vec3 cor = mix(uCorA, uCorB, faixa);
  cor = mix(cor, uCorC, smoothstep(0.2, 1.0, 0.5 + 0.5 * r.y) * 0.3);
  float ao = oclusao(p, n);
  float fino = clamp(1.0 + cena(p - n * 0.16) / 0.16, 0.0, 1.0);
  vec3 base = cor * (0.3 + 0.7 * (nl * 0.5 + 0.5)) * (0.55 + 0.45 * ao);
  base += mix(uCorB, uCorC, 0.5) * fino * 0.4;
  vec3 c = mix(base, ambiente(r) * (0.5 + 0.5 * ao), clamp(fres * 0.9 + 0.08, 0.0, 1.0));
  c += pow(max(dot(r, luz), 0.0), 70.0) * 1.3 * ao;
  c += pow(max(dot(r, normalize(vec3(0.75, 0.15, 0.65))), 0.0), 20.0) * uCorC * 0.4;
  vec3 iri = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + (1.0 - nv) * 1.3 + uT * 0.04));
  c += mix(iri, uCorC, 0.45) * pow(1.0 - nv, 3.0) * 0.28;
  float cinza = dot(c, vec3(0.299, 0.587, 0.114));
  return mix(c, vec3(cinza) * 0.8, uCinza);
}

vec2 naEsfera(vec3 ro, vec3 rd, vec3 c, float r) {
  vec3 oc = ro - c;
  float b = dot(oc, rd);
  float h = b * b - dot(oc, oc) + r * r;
  if (h < 0.0) return vec2(1e4, -1e4);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}

vec2 naCaixa(vec3 ro, vec3 rd, vec3 c, vec3 m) {
  vec3 lado = vec3(rd.x >= 0.0 ? 1.0 : -1.0, rd.y >= 0.0 ? 1.0 : -1.0, rd.z >= 0.0 ? 1.0 : -1.0);
  vec3 inv = lado / max(abs(rd), vec3(1e-5));
  vec3 t1 = (c - m - ro) * inv;
  vec3 t2 = (c + m - ro) * inv;
  vec3 tn = min(t1, t2);
  vec3 tf = max(t1, t2);
  float a = max(max(tn.x, tn.y), tn.z);
  float b = min(min(tf.x, tf.y), tf.z);
  return a <= b ? vec2(a, b) : vec2(1e4, -1e4);
}

vec2 juntar(vec2 a, vec2 b) { return vec2(min(a.x, b.x), max(a.y, b.y)); }

void main() {
  vec2 px = gl_FragCoord.xy - 0.5 * uRes;
  vec3 ro = vec3(0.0, 0.0, CAMERA);
  vec3 rd = normalize(vec3(px * uMundo, -CAMERA));
  vec3 centro = uCentro * uGiro;
  vec2 faixa = naEsfera(ro, rd, centro, uRaio * 1.15 + 0.1 + uAtrator.w * 1.6);
  if (uFioT.w > 0.001) faixa = juntar(faixa, naEsfera(ro, rd, (uFioA.xyz + uFioT.xyz) * 0.5, length(uFioT.xyz - uFioA.xyz) * 0.5 + uFioA.w + uFioT.w + 0.3));
  if (uForma > 0.002) faixa = juntar(faixa, naCaixa(uGiro * ro, uGiro * rd, vec3(uTextoCentro, 0.0), vec3(uCaixa.xy + 0.25, uCaixa.z + 0.25)));

  vec3 oc = centro - ro;
  float perto = length(oc - rd * dot(oc, rd)) - uRaio;
  float t = max(faixa.x, 0.0);
  float menor = 1e4;
  float tMenor = t;
  bool acertou = false;
  if (faixa.y > 0.0 && faixa.x < faixa.y) {
    float d = 1.0;
    for (int i = 0; i < 128; i++) {
      d = cena(ro + rd * t);
      if (d < menor) { menor = d; tMenor = t; }
      if (d < 0.00045 * t) { acertou = true; break; }
      t += d * 0.72;
      if (t > faixa.y) break;
    }
    if (!acertou && t <= faixa.y && d < uMundo * 2.0) acertou = true;
  }
  float cobre = acertou ? 1.0 : clamp(1.0 - menor / (uMundo * 1.25), 0.0, 1.0);
  float haloTexto = menor < 1e3 ? smoothstep(uCaixa.w * 0.9, 0.0, menor) * exp(-max(menor, 0.0) * 14.0) * 0.7 : 0.0;
  float halo = max(exp(-max(perto, 0.0) * 9.0), haloTexto) * (0.2 + uForca * 0.35) * (1.0 - uCinza * 0.8);
  vec2 fc = gl_FragCoord.xy;
  halo *= smoothstep(0.0, uBorda, min(min(fc.x, uRes.x - fc.x), min(fc.y, uRes.y - fc.y)));
  vec3 cor = vec3(0.0);
  gSuave = 1.0;
  if (cobre > 0.0) cor = sombrear(ro + rd * (acertou ? t : tMenor), rd);
  gl_FragColor = vec4(cor * cobre + uCorB * halo * (1.0 - cobre), cobre + halo * (1.0 - cobre));
}
`;
