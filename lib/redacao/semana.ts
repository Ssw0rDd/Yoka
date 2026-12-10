import { diaEmSaoPaulo } from "@/lib/planos/planos";

const DIA_MS = 86_400_000;
const DIA_RE = /^\d{4}-\d{2}-\d{2}$/;

const somar = (dia: string, n: number) => new Date(Date.parse(`${dia}T00:00:00Z`) + n * DIA_MS).toISOString().slice(0, 10);
const desdeSabado = (dia: string) => (new Date(`${dia}T00:00:00Z`).getUTCDay() + 1) % 7;

export function semanaDaRedacao(agora = Date.now()): string {
  const hoje = diaEmSaoPaulo(agora);
  return somar(hoje, -desdeSabado(hoje));
}

export function ehSabado(dia: unknown): dia is string {
  if (typeof dia !== "string" || !DIA_RE.test(dia)) return false;
  const instante = Date.parse(`${dia}T00:00:00Z`);
  return Number.isFinite(instante) && new Date(instante).toISOString().slice(0, 10) === dia && new Date(instante).getUTCDay() === 6;
}

export const semanaSeguinte = (semana: string) => somar(semana, 7);
export const fimDaSemana = (semana: string) => somar(semana, 6);

export function diasParaTrocar(agora = Date.now()): number {
  return 7 - desdeSabado(diaEmSaoPaulo(agora));
}

export const trocaEm = (semana: string) => `${semanaSeguinte(semana)}T00:00:00-03:00`;

export function rotuloDaTroca(dias: number): string {
  return dias >= 7 ? "tema novo hoje" : dias === 1 ? "troca amanhã" : `troca em ${dias} dias`;
}

export function diaMes(dia: string): string {
  const [, mes, d] = dia.split("-");
  return `${d}/${mes}`;
}
