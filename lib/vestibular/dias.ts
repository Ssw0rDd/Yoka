import { diaEmSaoPaulo } from "@/lib/planos/planos";
import { DIA_RE, type DataVestibular } from "@/lib/diario/preparo";
import { exameDe, type Exame } from "./catalogo";

const DIA_MS = 86_400_000;

export function diasAte(data: string, agora = Date.now()): number | null {
  if (!DIA_RE.test(data)) return null;
  const alvo = Date.parse(`${data}T00:00:00Z`);
  const hoje = Date.parse(`${diaEmSaoPaulo(agora)}T00:00:00Z`);
  if (!Number.isFinite(alvo)) return null;
  return Math.round((alvo - hoje) / DIA_MS);
}

export function rotuloDias(dias: number | null): string {
  if (dias === null) return "sem data";
  if (dias === 0) return "é hoje";
  if (dias === 1) return "é amanhã";
  if (dias < 0) return "já passou";
  return `faltam ${dias} dias`;
}

export type DataEfetiva = { data: string; situacao: "confirmada" | "prevista"; fase: string } | null;

export function dataDoExame(exame: Exame, ajustes: Record<string, DataVestibular>): DataEfetiva {
  const ajuste = ajustes[exame.id];
  if (ajuste) return { data: ajuste.data, situacao: ajuste.situacao, fase: exame.proxima?.fase ?? "" };
  return exame.proxima ? { data: exame.proxima.data, situacao: exame.proxima.situacao, fase: exame.proxima.fase } : null;
}

export function dataDoPreparo(
  vestibular: { exame: string; dataLivre?: string | null },
  ajustes: Record<string, DataVestibular>,
): DataEfetiva {
  if (vestibular.exame === "outro") {
    return vestibular.dataLivre && DIA_RE.test(vestibular.dataLivre)
      ? { data: vestibular.dataLivre, situacao: "confirmada", fase: "" }
      : null;
  }
  const exame = exameDe(vestibular.exame);
  return exame ? dataDoExame(exame, ajustes) : null;
}
