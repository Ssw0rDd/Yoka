import { DIA_RE } from "@/lib/diario/preparo";

const DIA_MS = 86_400_000;

export function periodo(de: unknown, ate: unknown, maxDias = 62): { de: string; ate: string } | null {
  if (typeof de !== "string" || typeof ate !== "string" || !DIA_RE.test(de) || !DIA_RE.test(ate)) return null;
  const a = Date.parse(`${de}T00:00:00Z`);
  const b = Date.parse(`${ate}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a || (b - a) / DIA_MS > maxDias) return null;
  return { de, ate };
}
