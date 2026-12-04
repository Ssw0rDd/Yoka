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
    resumo: "Três perguntas por dia.",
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
    resumo: "Trinta perguntas e o playground.",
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
    resumo: "Oitenta perguntas, playground, figuras e prioridade.",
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
    resumo: "Duzentas perguntas, playground, figuras, voz e a fila da frente.",
  },
];

const POR_ID = new Map(PLANOS.map((plano) => [plano.id, plano]));

// ID desconhecido cai no Livre em vez de lançar.
export function planoPorId(id: string | undefined): Plano {
  return POR_ID.get(id as IdPlano) ?? PLANOS[0]!;
}

// Plano pago vencido (ou sem data) vale como Livre na hora, sem precisar regravar a pessoa.
export function planoVigente(plano: IdPlano, ate: string | null, agora = Date.now()): Plano {
  if (plano === "livre") return PLANOS[0]!;
  const fim = ate ? Date.parse(ate) : NaN;
  if (!Number.isFinite(fim) || fim <= agora) return PLANOS[0]!;
  return planoPorId(plano);
}

export function diaEmSaoPaulo(agora = Date.now()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
}

// -03:00 fixo: São Paulo não tem horário de verão desde 2019.
export function inicioDoDiaEmSaoPaulo(agora = Date.now()): number {
  return Date.parse(`${diaEmSaoPaulo(agora)}T00:00:00-03:00`);
}

// Desconto limitado a 90%, para nenhum plano pago sair de graça.
export function precoComDesconto(centavos: number, percentual: number): number {
  const corte = Math.min(90, Math.max(0, Math.round(percentual)));
  return Math.round(centavos * (100 - corte) / 100);
}

// "Mês" aqui é 30 dias corridos, o mesmo prazo do "Comprar 30 dias" da vitrine.
export function acrescentarMes(desde = Date.now()): string {
  const data = new Date(desde);
  data.setUTCDate(data.getUTCDate() + 30);
  return data.toISOString();
}
