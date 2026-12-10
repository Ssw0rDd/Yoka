export type IdPlano = "livre" | "estudo" | "foco" | "tutor";

export type Plano = {
  id: IdPlano;
  nome: string;
  precoCentavos: number;
  perguntasDia: number;
  playground: boolean;
  figuras: boolean;
  voz: boolean;
  prioridade: 0 | 1 | 2;
  resumo: string;
};

export const PLANOS: readonly Plano[] = [
  {
    id: "livre",
    nome: "Livre",
    precoCentavos: 0,
    perguntasDia: 3,
    playground: false,
    figuras: false,
    voz: false,
    prioridade: 0,
    resumo: "Três perguntas por dia para experimentar.",
  },
  {
    id: "estudo",
    nome: "Estudo",
    precoCentavos: 1900,
    perguntasDia: 30,
    playground: true,
    figuras: false,
    voz: false,
    prioridade: 0,
    resumo: "Trinta perguntas por dia e o playground para mexer.",
  },
  {
    id: "foco",
    nome: "Foco",
    precoCentavos: 3900,
    perguntasDia: 80,
    playground: true,
    figuras: true,
    voz: false,
    prioridade: 1,
    resumo: "Oitenta perguntas por dia, playground, figuras e prioridade nos horários de pico.",
  },
  {
    id: "tutor",
    nome: "Tutor",
    precoCentavos: 7900,
    perguntasDia: 200,
    playground: true,
    figuras: true,
    voz: true,
    prioridade: 2,
    resumo: "Duzentas perguntas por dia, conversa por voz e resposta primeiro nos horários de pico.",
  },
];

const POR_ID = new Map(PLANOS.map((plano) => [plano.id, plano]));

export function planoPorId(id: string | undefined): Plano {
  return POR_ID.get(id as IdPlano) ?? PLANOS[0]!;
}

export function planoVigente(plano: IdPlano, ate: string | null, agora = Date.now()): Plano {
  if (plano === "livre") return PLANOS[0]!;
  const fim = ate ? Date.parse(ate) : NaN;
  if (!Number.isFinite(fim) || fim <= agora) return PLANOS[0]!;
  return planoPorId(plano);
}

const DIA_SP = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });

export function diaEmSaoPaulo(agora = Date.now()): string {
  return DIA_SP.format(agora);
}

export function inicioDoDiaEmSaoPaulo(agora = Date.now()): number {
  return Date.parse(`${diaEmSaoPaulo(agora)}T00:00:00-03:00`);
}

export function precoComDesconto(centavos: number, percentual: number): number {
  const corte = Math.min(90, Math.max(0, Math.round(percentual)));
  return Math.round(centavos * (100 - corte) / 100);
}

export function acrescentarMes(desde = Date.now()): string {
  const data = new Date(desde);
  data.setUTCDate(data.getUTCDate() + 30);
  return data.toISOString();
}
