export type FaseLiquido = "ouvindo" | "pensando" | "falando";
type Vec3 = [number, number, number];
type Cor = [number, number, number];

export const RAIO_CHEIO = 0.95;
export const RAIO_BOLA = 0.27;
export const CAMERA = 6;
export const MAX_ONDAS = 4;
const FOLGA_BORDA = 0.22;
export const SANGRA_PX = 72;
const VIDA_ONDA = 2.6;

const CORES: Record<FaseLiquido, [Cor, Cor, Cor]> = {
  ouvindo: [[0.427, 0.157, 0.851], [0.655, 0.545, 0.98], [0.93, 0.914, 0.996]],
  pensando: [[0.298, 0.114, 0.584], [0.486, 0.227, 0.929], [0.655, 0.545, 0.98]],
  falando: [[0.745, 0.094, 0.365], [0.925, 0.282, 0.6], [0.984, 0.812, 0.91]],
};
const VELOCIDADE: Record<FaseLiquido, number> = { ouvindo: 0.55, pensando: 1.8, falando: 1 };
const AGITO: Record<FaseLiquido, number> = { ouvindo: 0, pensando: 0.6, falando: 0.15 };
const RAIO: Record<FaseLiquido, number> = { ouvindo: RAIO_CHEIO, pensando: 0.8, falando: RAIO_CHEIO };

export type Mola = { x: number; v: number };
const mola = (x = 0): Mola => ({ x, v: 0 });

export function moverMola(m: Mola, alvo: number, rigidez: number, amortecimento: number, dt: number) {
  let resto = Math.min(Math.max(dt, 0), 0.1);
  while (resto > 1e-6) {
    const h = Math.min(resto, 1 / 120);
    m.v += ((alvo - m.x) * rigidez - m.v * amortecimento) * h;
    m.x += m.v * h;
    resto -= h;
  }
}

const limitar = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
const suave = (a: number, b: number, x: number) => {
  const t = limitar((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export type Cena = { largura: number; altura: number; mundoPorPx: number; meiaLargura: number; meiaAltura: number; sangra: number };

export function medirCena(largura: number, altura: number, janelaLargura: number, janelaAltura: number): Cena {
  const diametro = Math.max(96, Math.min(260, janelaLargura * 0.58, janelaAltura * 0.38, altura * 0.78));
  const mundoPorPx = (2 * RAIO_CHEIO) / diametro;
  return {
    largura,
    altura,
    mundoPorPx,
    meiaLargura: (largura / 2) * mundoPorPx,
    meiaAltura: (altura / 2) * mundoPorPx,
    sangra: SANGRA_PX * mundoPorPx,
  };
}

export function paraMundo(cena: Cena, x: number, y: number): [number, number] {
  return [(x - cena.largura / 2) * cena.mundoPorPx, (cena.altura / 2 - y) * cena.mundoPorPx];
}

export type MedidaTexto = { largura: number; altura: number; alcance: number; em: number };
export type Caixa = { meiaL: number; meiaA: number; meiaEspessura: number; alcance: number; centroY: number; radial?: boolean };

export function caixaDoTexto(medida: MedidaTexto, cena: Cena): Caixa {
  const centroY = -Math.min(0.16, cena.meiaAltura * 0.1);
  const fundoDaBola = cena.meiaAltura - FOLGA_BORDA - 2 * RAIO_BOLA;
  const emPelaAltura = Math.max(0.3, (fundoDaBola - 0.08 - centroY) / 0.75);
  let porTexel = Math.min(0.72, emPelaAltura) / medida.em;
  const maxMeiaL = Math.max(0.5, cena.meiaLargura - 0.12);
  if ((medida.largura / 2) * porTexel > maxMeiaL) porTexel = maxMeiaL / (medida.largura / 2);
  const em = medida.em * porTexel;
  return {
    meiaL: (medida.largura / 2) * porTexel,
    meiaA: (medida.altura / 2) * porTexel,
    meiaEspessura: em * 0.16,
    alcance: medida.alcance * porTexel,
    centroY,
  };
}

export const LADO_FORMA_MUNDO = 1.7;

export function caixaDaForma(medida: MedidaTexto, cena: Cena): Caixa {
  const topo = cena.meiaAltura - FOLGA_BORDA - 2 * RAIO_BOLA - 0.08;
  const fundo = -cena.meiaAltura + 0.1;
  const lado = Math.max(0.5, Math.min(LADO_FORMA_MUNDO, topo - fundo, 2 * (cena.meiaLargura - 0.12)));
  const centroY = limitar(-Math.min(0.16, cena.meiaAltura * 0.1), fundo + lado / 2, topo - lado / 2);
  const porTexel = lado / medida.em;
  return {
    meiaL: (medida.largura / 2) * porTexel,
    meiaA: (medida.altura / 2) * porTexel,
    meiaEspessura: lado * 0.08,
    alcance: medida.alcance * porTexel,
    centroY,
    radial: true,
  };
}

export function cantoDaBola(cena: Cena, caixa: Caixa | null): [number, number] {
  const margem = FOLGA_BORDA + RAIO_BOLA;
  const limiteX = cena.meiaLargura - margem;
  const x = caixa ? Math.min(limiteX, caixa.meiaL * 0.92 + RAIO_BOLA) : limiteX;
  return [Math.max(0, x), Math.max(0, cena.meiaAltura - margem)];
}

export type Onda = { x: number; y: number; z: number; nasceu: number };
export type Pegou = "gota" | "texto" | null;

export type Liquido = {
  tempo: number;
  t: number;
  forca: number;
  agit: number;
  raio: number;
  cinza: number;
  cores: [Cor, Cor, Cor];
  forma: Mola;
  tremor: Mola;
  atrX: Mola;
  atrY: Mola;
  atrZ: Mola;
  atrForca: Mola;
  puxX: Mola;
  puxY: Mola;
  puxRaio: Mola;
  superficie: Vec3;
  normal: Vec3;
  yaw: Mola;
  pitch: Mola;
  giroYaw: number;
  giroPitch: number;
  velYaw: number;
  velPitch: number;
  ondas: Onda[];
  mao: {
    dentro: boolean;
    sobre: boolean;
    pressionada: boolean;
    pegou: Pegou;
    x: number;
    y: number;
    inicio: [number, number];
    ultimo: [number, number];
    alvo: Vec3;
    raioPuxa: number;
  };
  quadro: Quadro;
};

export type Quadro = {
  mundoPorPx: number;
  t: number;
  forca: number;
  agit: number;
  cinza: number;
  cores: [Cor, Cor, Cor];
  giro: Float32Array;
  giroRuido: Float32Array;
  centro: Vec3;
  raio: number;
  atrator: [number, number, number, number];
  fioA: [number, number, number, number];
  fioM: [number, number, number, number];
  fioT: [number, number, number, number];
  ondas: Float32Array;
  tremor: number;
  caixa: [number, number, number, number];
  textoCentro: [number, number];
  forma: number;
  liga: number;
  radial: number;
};

export function criarLiquido(): Liquido {
  return {
    tempo: 0,
    t: 0,
    forca: 0,
    agit: 0,
    raio: RAIO_CHEIO,
    cinza: 0,
    cores: CORES.ouvindo.map((cor) => [...cor]) as [Cor, Cor, Cor],
    forma: mola(),
    tremor: mola(),
    atrX: mola(),
    atrY: mola(),
    atrZ: mola(),
    atrForca: mola(),
    puxX: mola(),
    puxY: mola(),
    puxRaio: mola(),
    superficie: [0, 0, 0],
    normal: [0, 0, 1],
    yaw: mola(),
    pitch: mola(),
    giroYaw: 0,
    giroPitch: 0,
    velYaw: 0,
    velPitch: 0,
    ondas: [],
    mao: { dentro: false, sobre: false, pressionada: false, pegou: null, x: 0, y: 0, inicio: [0, 0], ultimo: [0, 0], alvo: [0, 0, 0], raioPuxa: 0 },
    quadro: {
      mundoPorPx: 0.01,
      t: 0,
      forca: 0,
      agit: 0,
      cinza: 0,
      cores: CORES.ouvindo.map((cor) => [...cor]) as [Cor, Cor, Cor],
      giro: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]),
      giroRuido: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]),
      centro: [0, 0, 0],
      raio: RAIO_CHEIO,
      atrator: [0, 0, 0, 0],
      fioA: [0, 0, 0, 0],
      fioM: [0, 0, 0, 0],
      fioT: [0, 0, 0, 0],
      ondas: new Float32Array(MAX_ONDAS * 4).fill(-1),
      tremor: 0,
      caixa: [1, 1, 0.1, 0.1],
      textoCentro: [0, 0],
      forma: 0,
      liga: 0.12,
      radial: 0,
    },
  };
}

export function geometria(l: Liquido, cena: Cena, caixa: Caixa | null) {
  const m = caixa ? limitar(l.forma.x, 0, 1) : 0;
  const encolhe = suave(0, 0.55, m);
  const sobe = suave(0.2, 0.9, m);
  const [cx, cy] = cantoDaBola(cena, caixa);
  const cheio = l.raio + l.forca * 0.06;
  const bola = RAIO_BOLA * (l.raio / RAIO_CHEIO) + l.forca * 0.05;
  return {
    centro: [cx * sobe, cy * sobe, 0] as Vec3,
    raio: cheio + (bola - cheio) * encolhe,
    forma: m,
    liga: 0.12 + 0.4 * Math.sin(Math.PI * m),
  };
}

function matrizGiro(yaw: number, pitch: number): number[] {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const cb = Math.cos(pitch);
  const sb = Math.sin(pitch);
  return [c, 0, s, sb * s, cb, -sb * c, -cb * s, sb, cb * c];
}
const girar = (m: number[], v: Vec3): Vec3 => [
  m[0]! * v[0] + m[1]! * v[1] + m[2]! * v[2],
  m[3]! * v[0] + m[4]! * v[1] + m[5]! * v[2],
  m[6]! * v[0] + m[7]! * v[1] + m[8]! * v[2],
];
const desgirar = (m: number[], v: Vec3): Vec3 => [
  m[0]! * v[0] + m[3]! * v[1] + m[6]! * v[2],
  m[1]! * v[0] + m[4]! * v[1] + m[7]! * v[2],
  m[2]! * v[0] + m[5]! * v[1] + m[8]! * v[2],
];

export function tocarLiquido(l: Liquido, cena: Cena, caixa: Caixa | null, x: number, y: number): { alvo: Exclude<Pegou, null>; ponto: Vec3; normal: Vec3 } | null {
  const [X, Y] = paraMundo(cena, x, y);
  const g = geometria(l, cena, caixa);
  const giro = matrizGiro(l.yaw.x, l.pitch.x);
  const tamanho = Math.hypot(X, Y, CAMERA);
  const ro = girar(giro, [0, 0, CAMERA]);
  const rd = girar(giro, [X / tamanho, Y / tamanho, -CAMERA / tamanho]);
  const oc: Vec3 = [ro[0] - g.centro[0], ro[1] - g.centro[1], ro[2] - g.centro[2]];
  const b = oc[0] * rd[0] + oc[1] * rd[1] + oc[2] * rd[2];
  const raio = g.raio * 1.12;
  const h = b * b - (oc[0] ** 2 + oc[1] ** 2 + oc[2] ** 2) + raio * raio;
  if (h >= 0) {
    const t = -b - Math.sqrt(h);
    const n: Vec3 = [ro[0] + rd[0] * t - g.centro[0], ro[1] + rd[1] * t - g.centro[1], ro[2] + rd[2] * t - g.centro[2]];
    const comprimento = Math.hypot(...n) || 1;
    const normal: Vec3 = [n[0] / comprimento, n[1] / comprimento, n[2] / comprimento];
    const ponto: Vec3 = [g.centro[0] + normal[0] * g.raio, g.centro[1] + normal[1] * g.raio, g.centro[2] + normal[2] * g.raio];
    return { alvo: "gota", ponto: desgirar(giro, ponto), normal: desgirar(giro, normal) };
  }
  if (caixa && g.forma > 0.5 && Math.abs(rd[2]) > 1e-4) {
    const frente = caixa.meiaEspessura;
    const t = (frente - ro[2]) / rd[2];
    const px = ro[0] + rd[0] * t;
    const py = ro[1] + rd[1] * t;
    const folga = caixa.alcance * 0.5;
    if (Math.abs(px) <= caixa.meiaL - folga && Math.abs(py - caixa.centroY) <= caixa.meiaA - folga) {
      return { alvo: "texto", ponto: desgirar(giro, [px, py, frente]), normal: desgirar(giro, [0, 0, 1]) };
    }
  }
  return null;
}

export function bolaNaTela(l: Liquido, cena: Cena, caixa: Caixa | null) {
  const g = geometria(l, cena, caixa);
  const [cx, cy, cz] = desgirar(matrizGiro(l.yaw.x, l.pitch.x), g.centro);
  const projecao = CAMERA / Math.max(CAMERA - cz, 0.5);
  const silhueta = CAMERA / Math.sqrt(CAMERA ** 2 - Math.min(g.raio, CAMERA * 0.9) ** 2);
  return {
    x: cena.largura / 2 + (cx * projecao) / cena.mundoPorPx,
    y: cena.altura / 2 - (cy * projecao) / cena.mundoPorPx,
    r: (g.raio * projecao * silhueta) / cena.mundoPorPx,
  };
}

export function maoMove(l: Liquido, cena: Cena, caixa: Caixa | null, x: number, y: number) {
  const m = l.mao;
  const [X, Y] = paraMundo(cena, x, y);
  const toque = tocarLiquido(l, cena, caixa, x, y);
  m.dentro = true;
  m.sobre = Boolean(toque);
  m.x = x;
  m.y = y;
  m.alvo = toque
    ? [toque.ponto[0] + toque.normal[0] * 0.12, toque.ponto[1] + toque.normal[1] * 0.12, toque.ponto[2] + toque.normal[2] * 0.12]
    : [X, Y, 0];
  if (m.pressionada) {
    l.velYaw = limitar(l.velYaw + (X - m.ultimo[0]) * 4, -5, 5);
    l.velPitch = limitar(l.velPitch - (Y - m.ultimo[1]) * 4, -5, 5);
  }
  m.ultimo = [X, Y];
}

export function maoAperta(l: Liquido, cena: Cena, caixa: Caixa | null, x: number, y: number): Pegou {
  maoMove(l, cena, caixa, x, y);
  const m = l.mao;
  const toque = tocarLiquido(l, cena, caixa, x, y);
  m.pressionada = true;
  m.inicio = paraMundo(cena, x, y);
  m.ultimo = m.inicio;
  m.pegou = toque?.alvo ?? null;
  if (!toque) return null;
  const g = geometria(l, cena, caixa);
  l.superficie = toque.ponto;
  l.normal = toque.normal;
  m.raioPuxa = toque.alvo === "texto" ? 0.08 : limitar(g.raio * 0.24, 0.08, 0.22);
  l.tremor.v += toque.alvo === "gota" ? 2.6 : 1.2;
  novaOnda(l, toque.ponto);
  return m.pegou;
}

export function maoSolta(l: Liquido) {
  l.mao.pressionada = false;
}

export function maoSai(l: Liquido) {
  l.mao.dentro = false;
  l.mao.sobre = false;
}

export function novaOnda(l: Liquido, ponto: Vec3) {
  l.ondas.push({ x: ponto[0], y: ponto[1], z: ponto[2], nasceu: l.tempo });
  if (l.ondas.length > MAX_ONDAS) l.ondas.shift();
}

export type Alvo = { fase: FaseLiquido; forca: number; mudo: boolean; texto: boolean };

export function avancar(l: Liquido, alvo: Alvo, dt: number, cena: Cena) {
  const passo = (base: number) => 1 - Math.pow(1 - base, dt * 60);
  const fase = alvo.fase;
  l.tempo += dt;
  l.forca += (alvo.forca - l.forca) * passo(alvo.forca > l.forca ? 0.35 : 0.12);
  l.agit += (AGITO[fase] - l.agit) * passo(0.05);
  l.raio += (RAIO[fase] * (alvo.mudo ? 0.88 : 1) - l.raio) * passo(0.08);
  l.cinza += ((alvo.mudo ? 1 : 0) - l.cinza) * passo(0.08);
  l.t += dt * (VELOCIDADE[fase] + l.forca * 1.4) * (alvo.mudo ? 0.3 : 1);
  CORES[fase].forEach((cor, i) => {
    for (let c = 0; c < 3; c += 1) l.cores[i]![c]! += (cor[c]! - l.cores[i]![c]!) * passo(0.06);
  });
  moverMola(l.forma, alvo.texto ? 1 : 0, alvo.texto ? 9 : 36, alvo.texto ? 6 : 12, dt);

  const m = l.mao;
  moverMola(l.atrX, m.alvo[0], 40, 11, dt);
  moverMola(l.atrY, m.alvo[1], 40, 11, dt);
  moverMola(l.atrZ, m.alvo[2], 40, 11, dt);
  moverMola(l.atrForca, m.dentro ? (m.pressionada ? 0.15 : m.sobre ? 0.11 : 0.09) : 0, 18, 8, dt);

  const puxando = m.pressionada && m.pegou !== null;
  let px = 0;
  let py = 0;
  if (puxando) {
    px = m.ultimo[0] - m.inicio[0];
    py = m.ultimo[1] - m.inicio[1];
    const tamanho = Math.hypot(px, py);
    if (tamanho > 0.85) {
      px *= 0.85 / tamanho;
      py *= 0.85 / tamanho;
    }
    const folga = cena.sangra - m.raioPuxa * 1.4;
    const [sx, sy] = l.superficie;
    px = limitar(sx + px, -cena.meiaLargura - folga, cena.meiaLargura + folga) - sx;
    py = limitar(sy + py, -cena.meiaAltura - folga, cena.meiaAltura + folga) - sy;
  }
  moverMola(l.puxX, px, puxando ? 60 : 75, puxando ? 12 : 4.2, dt);
  moverMola(l.puxY, py, puxando ? 60 : 75, puxando ? 12 : 4.2, dt);
  moverMola(l.puxRaio, puxando ? m.raioPuxa : 0, puxando ? 40 : 14, puxando ? 12 : 7, dt);

  const nx = m.dentro ? limitar((m.x / Math.max(cena.largura, 1)) * 2 - 1, -1, 1) : 0;
  const ny = m.dentro ? limitar((m.y / Math.max(cena.altura, 1)) * 2 - 1, -1, 1) : 0;
  moverMola(l.yaw, limitar(nx * 0.22 + (puxando ? l.puxX.x * 0.55 : 0), -0.65, 0.65), 26, 5, dt);
  moverMola(l.pitch, limitar(ny * 0.18 - (puxando ? l.puxY.x * 0.55 : 0), -0.55, 0.55), 26, 5, dt);

  const freio = Math.exp(-dt * 1.8);
  l.velYaw *= freio;
  l.velPitch *= freio;
  l.giroYaw = (l.giroYaw + (l.velYaw + 0.12) * dt) % (Math.PI * 2);
  l.giroPitch = (l.giroPitch + l.velPitch * dt) % (Math.PI * 2);

  moverMola(l.tremor, 0, 170, 7, dt);
  l.ondas = l.ondas.filter((onda) => l.tempo - onda.nasceu < VIDA_ONDA);
}

function rotacao(saida: Float32Array, yaw: number, pitch: number) {
  const m = matrizGiro(yaw, pitch);
  saida.set([m[0]!, m[3]!, m[6]!, m[1]!, m[4]!, m[7]!, m[2]!, m[5]!, m[8]!]);
}

function montarFio(l: Liquido, q: Quadro) {
  const w = Math.max(0, l.puxRaio.x);
  const [sx, sy, sz] = l.superficie;
  const [nx, ny, nz] = l.normal;
  const comprimento = Math.hypot(l.puxX.x, l.puxY.x);
  const estica = limitar(comprimento / 0.85, 0, 1);
  const px = l.puxX.x;
  const py = l.puxY.x;
  const pz = comprimento * 0.35;
  const afunda = w * 0.9 * (1 - suave(0, 0.25, comprimento));
  const ponta: Vec3 = [sx + px - nx * afunda, sy + py - ny * afunda, sz + pz - nz * afunda];
  const raioBase = w * 1.15;
  const recuo = raioBase + 0.03;
  const base: Vec3 = [sx - nx * recuo, sy - ny * recuo, sz - nz * recuo];
  q.fioA = [base[0], base[1], base[2], raioBase];
  const raiz: Vec3 = [sx - nx * w * 0.8, sy - ny * w * 0.8, sz - nz * w * 0.8];
  q.fioM = [(raiz[0] + ponta[0]) / 2, (raiz[1] + ponta[1]) / 2, (raiz[2] + ponta[2]) / 2, w * (1 - 0.55 * estica)];
  q.fioT = [ponta[0], ponta[1], ponta[2], w];
}

export function noQuadro(l: Liquido, cena: Cena, caixa: Caixa | null): Quadro {
  const q = l.quadro;
  const g = geometria(l, cena, caixa);
  q.mundoPorPx = cena.mundoPorPx;
  q.t = l.t;
  q.forca = l.forca;
  q.agit = l.agit;
  q.cinza = l.cinza;
  q.cores = l.cores;
  rotacao(q.giro, l.yaw.x, l.pitch.x);
  rotacao(q.giroRuido, l.giroYaw, l.giroPitch);
  q.centro = g.centro;
  q.raio = g.raio;
  q.atrator = [l.atrX.x, l.atrY.x, l.atrZ.x, Math.max(0, l.atrForca.x)];
  montarFio(l, q);
  for (let i = 0; i < MAX_ONDAS; i += 1) {
    const onda = l.ondas[i];
    q.ondas.set(onda ? [onda.x, onda.y, onda.z, l.tempo - onda.nasceu] : [0, 0, 0, -1], i * 4);
  }
  q.tremor = l.tremor.x;
  q.caixa = caixa ? [caixa.meiaL, caixa.meiaA, caixa.meiaEspessura, caixa.alcance] : [1, 1, 0.1, 0.1];
  q.textoCentro = [0, caixa?.centroY ?? 0];
  q.forma = g.forma;
  q.liga = g.liga;
  q.radial = caixa?.radial ? 1 : 0;
  return q;
}
