// Um traço é uma linha livre: caneta ou marca-texto.
// Os pontos vêm achatados (x0, y0, x1, y1, ...) para o JSON ficar pequeno.
export type Traco = {
  cor: string;
  largura: number;
  modo: "caneta" | "marca";
  pontos: number[];
};

export const LIMITE_TRACOS = 400;
export const LIMITE_PONTOS_TRACO = 4000;
export const LIMITE_PONTOS_TOTAL = 80_000;

export function caminhoTraco(pontos: number[]): string {
  if (pontos.length < 2) return "";
  if (pontos.length < 4) return `M ${pontos[0]} ${pontos[1]} l 0.01 0`;
  let d = `M ${pontos[0]} ${pontos[1]}`;
  // Curva pelos pontos médios: suaviza a mão sem perder o desenho.
  for (let i = 2; i < pontos.length - 2; i += 2) {
    const mx = (pontos[i] + pontos[i + 2]) / 2;
    const my = (pontos[i + 1] + pontos[i + 3]) / 2;
    d += ` Q ${pontos[i]} ${pontos[i + 1]} ${mx} ${my}`;
  }
  const n = pontos.length;
  d += ` L ${pontos[n - 2]} ${pontos[n - 1]}`;
  return d;
}

function distancia2AoSegmento(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const vx = bx - ax;
  const vy = by - ay;
  const comprimento2 = vx * vx + vy * vy;
  const t = comprimento2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / comprimento2));
  const dx = ax + t * vx - px;
  const dy = ay + t * vy - py;
  return dx * dx + dy * dy;
}

// A borracha mede até o segmento, não só até os pontos: uma reta longa apaga pelo meio.
export function apagarPerto(tracos: Traco[], x: number, y: number, raio: number): Traco[] | null {
  const raio2 = raio * raio;
  const restantes = tracos.filter((traco) => {
    const p = traco.pontos;
    if (p.length === 2) return (p[0] - x) ** 2 + (p[1] - y) ** 2 > raio2;
    for (let i = 0; i + 3 < p.length; i += 2) {
      if (distancia2AoSegmento(x, y, p[i], p[i + 1], p[i + 2], p[i + 3]) <= raio2) return false;
    }
    return true;
  });
  return restantes.length === tracos.length ? null : restantes;
}

export function arredondar(valor: number): number {
  return Math.round(valor * 10) / 10;
}
