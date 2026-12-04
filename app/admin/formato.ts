import type { IdPlano } from "@/lib/planos/planos";

export const FUSO = "America/Sao_Paulo";

const reais = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const reaisCurto = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: FUSO });
const dataHoraLonga = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "medium", timeZone: FUSO });
const dataCurta = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: FUSO });
const relativo = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });

export function emReais(centavos: number): string {
  return reais.format(centavos / 100);
}

export function emReaisCurto(reaisValor: number): string {
  return reaisCurto.format(reaisValor);
}

export function quando(iso: string | null | undefined): string {
  if (!iso) return "—";
  const instante = Date.parse(iso);
  return Number.isFinite(instante) ? dataHora.format(instante) : "—";
}

// Com segundos, para detalhes de registro.
export function quandoCompleto(iso: string | null | undefined): string {
  if (!iso) return "—";
  const instante = Date.parse(iso);
  return Number.isFinite(instante) ? `${dataHoraLonga.format(instante)} (horário de Brasília)` : "—";
}

export function dia(iso: string | null | undefined): string {
  if (!iso) return "—";
  const instante = Date.parse(iso);
  return Number.isFinite(instante) ? dataCurta.format(instante) : "—";
}

export function haQuanto(iso: string, agora = Date.now()): string {
  const instante = Date.parse(iso);
  if (!Number.isFinite(instante)) return "";
  const segundos = Math.round((instante - agora) / 1000);
  const abs = Math.abs(segundos);
  if (abs < 45) return "agora";
  if (abs < 3600) return relativo.format(Math.round(segundos / 60), "minute");
  if (abs < 86_400) return relativo.format(Math.round(segundos / 3600), "hour");
  if (abs < 86_400 * 30) return relativo.format(Math.round(segundos / 86_400), "day");
  return relativo.format(Math.round(segundos / (86_400 * 30)), "month");
}

export const NOME_PLANO: Record<IdPlano, string> = { livre: "Livre", estudo: "Estudo", foco: "Foco", tutor: "Tutor" };
export const COR_PLANO: Record<IdPlano, string> = {
  livre: "var(--p-livre)",
  estudo: "var(--p-estudo)",
  foco: "var(--p-foco)",
  tutor: "var(--p-tutor)",
};

export function idCurto(id: string): string {
  return id.length > 10 ? `${id.slice(0, 6)}…${id.slice(-3)}` : id;
}

// datetime-local é lido como horário de São Paulo (sem horário de verão desde 2019).
export function isoDeCampoLocal(valor: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(valor)) return null;
  const instante = Date.parse(`${valor}:00-03:00`);
  return Number.isFinite(instante) ? new Date(instante).toISOString() : null;
}

export function campoLocalDeIso(iso: string | null): string {
  if (!iso) return "";
  const instante = Date.parse(iso);
  if (!Number.isFinite(instante)) return "";
  // en-CA formata a data como AAAA-MM-DD, o que o datetime-local espera.
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(instante);
  const parte = (tipo: string) => partes.find((item) => item.type === tipo)?.value ?? "00";
  return `${parte("year")}-${parte("month")}-${parte("day")}T${parte("hour")}:${parte("minute")}`;
}
