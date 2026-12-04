import { lerDetalheDeUso, type Registro, type TipoLog } from "./log";
import type { Pagamento } from "@/lib/planos/pessoa";
import type { IdPlano } from "@/lib/planos/planos";

// Métricas do painel calculadas no servidor a partir de registros, pessoas e pagamentos.
// Tudo em horário de São Paulo, que não tem horário de verão desde 2019 (UTC−3 fixo).

export const PERIODOS = [7, 30, 90] as const;
export type Periodo = (typeof PERIODOS)[number];

const HORA = 3_600_000;
const DIA = 86_400_000;
const DESLOCAMENTO_SP = -3 * HORA;
const TIPOS_ERRO: readonly TipoLog[] = ["tutor-falha", "gateway", "email-falha", "webhook-recusado"];
// Cada pergunta reservada na cota grava "pergunta N de M"; a devolução grava "pergunta devolvida ...".
// Perguntas feitas = reservadas menos devolvidas.
const PERGUNTA = /^pergunta \d+ de \d+$/;
const DEVOLVIDA = "pergunta devolvida";

// Sem parâmetro vale 30 dias; valor fora de 7/30/90 devolve null para a rota recusar.
export function periodoDe(bruto: string | null): Periodo | null {
  if (bruto === null || bruto === "") return 30;
  const n = Number(bruto);
  return (PERIODOS as readonly number[]).includes(n) ? (n as Periodo) : null;
}

// Valor do período atual e do anterior de mesmo tamanho. `anterior` é null quando
// o histórico guardado não cobre o período anterior (registros duram 90 dias).
export type Kpi = { atual: number | null; anterior: number | null };

export type DiaMetrica = {
  dia: string;
  perguntas: number;
  cadastros: number;
  receitaCentavos: number;
  pagamentos: number;
  erros: number;
};

export type UsoModelo = { modelo: string; chamadas: number; falhas: number; msMedio: number };
export type DiaModelo = { dia: string; chamadas: number; falhas: number; msMedio: number };

export type Metricas = {
  dias: Periodo;
  inicio: string;
  fim: string;
  // Início do período anterior, para o painel explicar a comparação.
  inicioAnterior: string;
  comparavel: boolean;
  kpis: {
    pessoasAtivas: Kpi;
    cadastros: Kpi;
    perguntas: Kpi;
    taxaErro: Kpi;
    receitaCentavos: Kpi;
    conversao: Kpi;
  };
  // Retrato de agora: não depende do período.
  assinantes: { estudo: number; foco: number; tutor: number; total: number };
  porPlano: Record<IdPlano, number>;
  porDia: DiaMetrica[];
  porHora: number[];
  topErros: { tipo: TipoLog; detalhe: string; n: number }[];
  modelos: { chamadas: number; falhas: number; msMedio: number; porDia: DiaModelo[]; porModelo: UsoModelo[] };
};

export type FonteMetricas = {
  // Em ordem cronológica, já a partir de algum instante antes do período anterior.
  registros: readonly Registro[];
  pagamentos: readonly Pick<Pagamento, "userId" | "valorCentavos" | "em">[];
  pessoas: readonly { planoAtual: IdPlano }[];
  // Desde quando os registros estão completos (prazo de retenção ou corte por teto).
  historicoDesde: number;
};

export type LeituraModelo = { funcao: string; modelo: string; ms: number; ok: boolean; tier: string | null };

// Detalhe de um registro "modelo": `${funcao}|${modeloKafox}|${ms}|${"ok"|"falha"}|${tier ou "-"}`.
// Usa o mesmo leitor do registro (lib/admin/log.ts), para os dois nunca divergirem.
export function lerDetalheModelo(detalhe: string): LeituraModelo | null {
  const uso = lerDetalheDeUso(detalhe);
  return uso ? { funcao: uso.funcao, modelo: uso.modelo, ms: uso.ms, ok: uso.ok, tier: uso.nivel } : null;
}

export function inicioDoDiaSp(instante: number): number {
  return Math.floor((instante + DESLOCAMENTO_SP) / DIA) * DIA - DESLOCAMENTO_SP;
}

export function horaSp(instante: number): number {
  return Math.floor((((instante + DESLOCAMENTO_SP) % DIA) + DIA) % DIA / HORA);
}

function chaveDia(inicioDia: number): string {
  // Meia-noite em São Paulo cai às 03:00 UTC do mesmo dia do calendário.
  return new Date(inicioDia).toISOString().slice(0, 10);
}

// Percentual com uma casa decimal; null quando não há base.
export function percentual(parte: number, todo: number): number | null {
  if (!todo) return null;
  return Math.round((parte / todo) * 1000) / 10;
}

type Janela = {
  ativos: Set<string>;
  cadastrados: Set<string>;
  reservadas: number;
  devolvidas: number;
  falhasTutor: number;
  receita: number;
};

function janelaVazia(): Janela {
  return { ativos: new Set(), cadastrados: new Set(), reservadas: 0, devolvidas: 0, falhasTutor: 0, receita: 0 };
}

export function calcularMetricas(fonte: FonteMetricas, dias: Periodo, agora: number): Metricas {
  const inicio = inicioDoDiaSp(agora) - (dias - 1) * DIA;
  // O período anterior tem o mesmo tamanho e termina no mesmo horário de hoje,
  // para que o dia de hoje (ainda pela metade) não puxe a comparação para baixo.
  const inicioAnterior = inicio - dias * DIA;
  const fimAnterior = agora - dias * DIA;
  const comparavel = inicioAnterior >= fonte.historicoDesde;

  const atual = janelaVazia();
  const anterior = janelaVazia();
  const porDia: DiaMetrica[] = Array.from({ length: dias }, (_, i) => ({
    dia: chaveDia(inicio + i * DIA), perguntas: 0, cadastros: 0, receitaCentavos: 0, pagamentos: 0, erros: 0,
  }));
  const porHora = Array.from({ length: 24 }, () => 0);
  const erros = new Map<string, { tipo: TipoLog; detalhe: string; n: number }>();
  const modeloDia = Array.from({ length: dias }, () => ({ chamadas: 0, falhas: 0, ms: 0 }));
  const porModelo = new Map<string, { chamadas: number; falhas: number; ms: number }>();
  let chamadas = 0;
  let falhasModelo = 0;
  let msTotal = 0;
  const cadastroEm = new Map<string, number>();

  for (const registro of fonte.registros) {
    const instante = Date.parse(registro.em);
    if (!Number.isFinite(instante) || instante < inicioAnterior || instante > agora) continue;
    const noAtual = instante >= inicio;
    // Entre fimAnterior e inicio fica a sobra do último dia do período anterior, cortada como explicado acima.
    if (!noAtual && instante > fimAnterior) continue;
    const janela = noAtual ? atual : anterior;
    const indice = noAtual ? Math.min(dias - 1, Math.floor((instante - inicio) / DIA)) : -1;
    const tipo = registro.tipo as string;

    if (tipo === "turno") {
      if (PERGUNTA.test(registro.detalhe)) {
        janela.reservadas += 1;
        if (registro.userId) janela.ativos.add(registro.userId);
        if (noAtual) {
          porDia[indice]!.perguntas += 1;
          porHora[horaSp(instante)]! += 1;
        }
      } else if (registro.detalhe.startsWith(DEVOLVIDA)) {
        janela.devolvidas += 1;
        if (noAtual && porDia[indice]!.perguntas > 0) porDia[indice]!.perguntas -= 1;
      }
    } else if (tipo === "cadastro") {
      if (registro.userId) {
        janela.cadastrados.add(registro.userId);
        cadastroEm.set(registro.userId, instante);
      }
      if (noAtual) porDia[indice]!.cadastros += 1;
    } else if (tipo === "modelo") {
      if (!noAtual) continue;
      const leitura = lerDetalheModelo(registro.detalhe);
      if (!leitura) continue;
      chamadas += 1;
      msTotal += leitura.ms;
      if (!leitura.ok) falhasModelo += 1;
      const dia = modeloDia[indice]!;
      dia.chamadas += 1;
      dia.ms += leitura.ms;
      if (!leitura.ok) dia.falhas += 1;
      const item = porModelo.get(leitura.modelo) ?? { chamadas: 0, falhas: 0, ms: 0 };
      item.chamadas += 1;
      item.ms += leitura.ms;
      if (!leitura.ok) item.falhas += 1;
      porModelo.set(leitura.modelo, item);
    }

    if (TIPOS_ERRO.includes(registro.tipo)) {
      if (registro.tipo === "tutor-falha") janela.falhasTutor += 1;
      if (noAtual) {
        porDia[indice]!.erros += 1;
        const chave = `${registro.tipo}\u0000${registro.detalhe}`;
        const item = erros.get(chave) ?? { tipo: registro.tipo, detalhe: registro.detalhe, n: 0 };
        item.n += 1;
        erros.set(chave, item);
      }
    }
  }

  // Quem se cadastrou na janela e pagou até o fim dela.
  // pagouAte guarda o primeiro pagamento de cada pessoa.
  const pagouAte = new Map<string, number>();
  for (const pagamento of fonte.pagamentos) {
    const instante = Date.parse(pagamento.em);
    if (!Number.isFinite(instante) || instante > agora) continue;
    const antes = pagouAte.get(pagamento.userId);
    if (antes === undefined || instante < antes) pagouAte.set(pagamento.userId, instante);
    if (instante >= inicio) {
      atual.receita += pagamento.valorCentavos;
      const dia = porDia[Math.min(dias - 1, Math.floor((instante - inicio) / DIA))]!;
      dia.receitaCentavos += pagamento.valorCentavos;
      dia.pagamentos += 1;
    } else if (instante >= inicioAnterior && instante <= fimAnterior) {
      anterior.receita += pagamento.valorCentavos;
    }
  }
  const convertidos = (janela: Janela, fim: number) => {
    let n = 0;
    for (const id of janela.cadastrados) {
      const pago = pagouAte.get(id);
      if (pago !== undefined && pago <= fim) n += 1;
    }
    return n;
  };

  const perguntas = (janela: Janela) => Math.max(0, janela.reservadas - janela.devolvidas);
  const seComparavel = (valor: number | null) => (comparavel ? valor : null);

  const porPlano: Record<IdPlano, number> = { livre: 0, estudo: 0, foco: 0, tutor: 0 };
  for (const pessoa of fonte.pessoas) porPlano[pessoa.planoAtual] = (porPlano[pessoa.planoAtual] ?? 0) + 1;

  return {
    dias,
    inicio: new Date(inicio).toISOString(),
    fim: new Date(agora).toISOString(),
    inicioAnterior: new Date(inicioAnterior).toISOString(),
    comparavel,
    kpis: {
      pessoasAtivas: { atual: atual.ativos.size, anterior: seComparavel(anterior.ativos.size) },
      cadastros: { atual: atual.cadastrados.size, anterior: seComparavel(anterior.cadastrados.size) },
      perguntas: { atual: perguntas(atual), anterior: seComparavel(perguntas(anterior)) },
      taxaErro: { atual: percentual(atual.falhasTutor, atual.reservadas), anterior: seComparavel(percentual(anterior.falhasTutor, anterior.reservadas)) },
      receitaCentavos: { atual: atual.receita, anterior: anterior.receita },
      conversao: {
        atual: percentual(convertidos(atual, agora), atual.cadastrados.size),
        anterior: seComparavel(percentual(convertidos(anterior, fimAnterior), anterior.cadastrados.size)),
      },
    },
    assinantes: { estudo: porPlano.estudo, foco: porPlano.foco, tutor: porPlano.tutor, total: porPlano.estudo + porPlano.foco + porPlano.tutor },
    porPlano,
    porDia,
    porHora,
    topErros: [...erros.values()].sort((a, b) => b.n - a.n || a.detalhe.localeCompare(b.detalhe)).slice(0, 8),
    modelos: {
      chamadas,
      falhas: falhasModelo,
      msMedio: chamadas ? Math.round(msTotal / chamadas) : 0,
      porDia: modeloDia.map((dia, i) => ({
        dia: porDia[i]!.dia, chamadas: dia.chamadas, falhas: dia.falhas, msMedio: dia.chamadas ? Math.round(dia.ms / dia.chamadas) : 0,
      })),
      porModelo: [...porModelo.entries()]
        .map(([modelo, item]) => ({ modelo, chamadas: item.chamadas, falhas: item.falhas, msMedio: Math.round(item.ms / item.chamadas) }))
        .sort((a, b) => b.chamadas - a.chamadas || a.modelo.localeCompare(b.modelo))
        .slice(0, 12),
    },
  };
}

export type Variacao = { direcao: "sobe" | "desce" | "igual" | "novo"; pct: number | null };

// Diferença entre o período atual e o anterior, para a seta do KPI. Contagens usam a
// diferença relativa (%); taxas já em percentual usam pontos percentuais (`emPontos`).
export function variacao(kpi: Kpi, emPontos = false): Variacao | null {
  if (kpi.atual === null || kpi.anterior === null) return null;
  if (kpi.atual === kpi.anterior) return { direcao: "igual", pct: 0 };
  if (emPontos) {
    const diferenca = Math.round((kpi.atual - kpi.anterior) * 10) / 10;
    return { direcao: diferenca > 0 ? "sobe" : diferenca < 0 ? "desce" : "igual", pct: Math.abs(diferenca) };
  }
  if (kpi.anterior === 0) return { direcao: "novo", pct: null };
  const pct = Math.round(((kpi.atual - kpi.anterior) / Math.abs(kpi.anterior)) * 1000) / 10;
  return { direcao: pct > 0 ? "sobe" : pct < 0 ? "desce" : "igual", pct: Math.abs(pct) };
}