export const DIAS = ["seg", "ter", "qua", "qui", "sex", "sab", "dom"] as const;
export type Dia = (typeof DIAS)[number];

const ROTULO: Record<Dia, string> = {
  seg: "Seg",
  ter: "Ter",
  qua: "Qua",
  qui: "Qui",
  sex: "Sex",
  sab: "Sáb",
  dom: "Dom",
};

const INGLES: Record<string, Dia> = {
  Mon: "seg",
  Tue: "ter",
  Wed: "qua",
  Thu: "qui",
  Fri: "sex",
  Sat: "sab",
  Sun: "dom",
};

export function rotuloDoDia(dia: Dia) {
  return ROTULO[dia];
}

// Aceita só dias conhecidos, sem repetição, e devolve sempre na ordem seg..dom.
export function limparDias(bruto: unknown): Dia[] {
  if (!Array.isArray(bruto)) return [];
  const visto = new Set<Dia>();
  const ordem: Dia[] = [];
  for (const item of bruto) {
    if (typeof item !== "string") continue;
    if (!(DIAS as readonly string[]).includes(item)) continue;
    const dia = item as Dia;
    if (visto.has(dia)) continue;
    visto.add(dia);
    ordem.push(dia);
  }
  return DIAS.filter((dia) => visto.has(dia));
}

// O dia vale no fuso de Brasília, não no do servidor.
export function diaDaSemana(agora = Date.now(), fuso = "America/Sao_Paulo"): Dia {
  const marca = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: fuso }).format(new Date(agora));
  return INGLES[marca] ?? "seg";
}

export function rotinaValeHoje(dias: Dia[], agora = Date.now()): boolean {
  if (!dias.length) return false;
  return dias.includes(diaDaSemana(agora));
}
