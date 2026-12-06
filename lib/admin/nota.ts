export const LIMITE_NOTA = 1000;

export type NotaInterna = { texto: string; em: string; adminId: string };

export function textoDaNota(bruto: unknown): string | null {
  if (typeof bruto !== "string") return null;
  const semControle = Array.from(bruto.replace(/\r\n?/g, "\n"))
    .filter((letra) => {
      const codigo = letra.codePointAt(0) ?? 0;
      return letra === "\n" || (codigo >= 32 && codigo !== 127);
    })
    .join("");
  const limpo = semControle.replace(/\n{3,}/g, "\n\n").trim();
  return limpo.length > LIMITE_NOTA ? null : limpo;
}

export function lerNotas(bruto: unknown): Record<string, NotaInterna> {
  if (!bruto || typeof bruto !== "object") return {};
  const saida: Record<string, NotaInterna> = {};
  for (const [id, item] of Object.entries(bruto as Record<string, Partial<NotaInterna>>)) {
    if (!id || typeof item?.texto !== "string" || !item.texto || typeof item.em !== "string" || typeof item.adminId !== "string") continue;
    saida[id] = { texto: item.texto.slice(0, LIMITE_NOTA), em: item.em, adminId: item.adminId };
  }
  return saida;
}

export const LIMITE_EXTRAS_POR_VEZ = 100;
export const LIMITE_EXTRAS_DIA = 500;

export type ExtraDia = { dia: string; n: number };

export function lerExtras(bruto: unknown): Record<string, ExtraDia> {
  if (!bruto || typeof bruto !== "object") return {};
  const saida: Record<string, ExtraDia> = {};
  for (const [id, item] of Object.entries(bruto as Record<string, Partial<ExtraDia>>)) {
    const n = Number(item?.n);
    if (!id || typeof item?.dia !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(item.dia) || !Number.isInteger(n) || n < 1) continue;
    saida[id] = { dia: item.dia, n: Math.min(n, LIMITE_EXTRAS_DIA) };
  }
  return saida;
}