import { describe, expect, it } from "vitest";
import { registroDe, type Registro, type TipoLog } from "./log";
import { calcularMetricas, horaSp, inicioDoDiaSp, lerDetalheModelo, percentual, periodoDe, variacao } from "./metricas";

// 15:00 UTC = 12:00 em São Paulo, sexta 04/12/2026.
const AGORA = Date.parse("2026-12-04T15:00:00.000Z");

function r(tipo: TipoLog, em: string, detalhe: string, userId?: string): Registro {
  return registroDe(tipo, detalhe, Date.parse(em), userId);
}

const REGISTROS: Registro[] = [
  // Antes do período anterior: fica de fora.
  r("turno", "2026-11-20T12:00:00.000Z", "pergunta 1 de 3", "velha"),
  // Período anterior (21/11 00:00 SP até 27/11 12:00 SP).
  r("cadastro", "2026-11-22T12:00:00.000Z", "conta com e-mail e senha", "beto"),
  r("turno", "2026-11-25T12:00:00.000Z", "pergunta 1 de 3", "beto"),
  // Depois do mesmo horário de 7 dias atrás: não entra na comparação.
  r("turno", "2026-11-27T16:00:00.000Z", "pergunta 2 de 3", "beto"),
  // Período atual (28/11 00:00 SP até agora).
  r("cadastro", "2026-11-29T12:00:00.000Z", "conta Google", "ana"),
  // 02:30 UTC de 01/12 é 23:30 de 30/11 em São Paulo.
  r("turno", "2026-12-01T02:30:00.000Z", "pergunta 2 de 3", "beto"),
  r("cadastro", "2026-12-03T12:00:00.000Z", "conta com e-mail e senha", "carla"),
  r("gateway", "2026-12-03T12:30:00.000Z", "triagem: HTTP 503"),
  r("modelo", "2026-12-03T13:00:00.000Z", "chat|kafox/b|800|falha|-", "ana"),
  r("gateway", "2026-12-04T12:00:00.000Z", "triagem: HTTP 503"),
  r("turno", "2026-12-04T13:00:00.000Z", "pergunta 1 de 30", "ana"),
  r("modelo", "2026-12-04T13:00:00.000Z", "chat|kafox/a|1200|ok|yoka-pro", "ana"),
  r("modelo", "2026-12-04T13:05:00.000Z", "formato inválido", "ana"),
  r("turno", "2026-12-04T13:10:00.000Z", "desafio gerado", "ana"),
  r("turno", "2026-12-04T13:30:00.000Z", "pergunta 2 de 30", "ana"),
  r("tutor-falha", "2026-12-04T13:31:00.000Z", "chat:timeout", "ana"),
  r("turno", "2026-12-04T13:31:00.000Z", "pergunta devolvida (falha, cancelamento ou recusa)", "ana"),
];

const PAGAMENTOS = [
  { userId: "ana", valorCentavos: 1900, em: "2026-12-02T12:00:00.000Z" },
  { userId: "beto", valorCentavos: 3900, em: "2026-11-26T12:00:00.000Z" },
  { userId: "dora", valorCentavos: 7900, em: "2026-10-01T12:00:00.000Z" },
];

const PESSOAS = [
  { planoAtual: "livre" as const },
  { planoAtual: "livre" as const },
  { planoAtual: "estudo" as const },
  { planoAtual: "tutor" as const },
];

function metricas(historicoDesde = AGORA - 90 * 86_400_000) {
  return calcularMetricas({ registros: REGISTROS, pagamentos: PAGAMENTOS, pessoas: PESSOAS, historicoDesde }, 7, AGORA);
}

describe("métricas do painel", () => {
  it("monta o período em dias de São Paulo e o anterior até o mesmo horário", () => {
    const m = metricas();
    expect(m.inicio).toBe("2026-11-28T03:00:00.000Z");
    expect(m.inicioAnterior).toBe("2026-11-21T03:00:00.000Z");
    expect(m.porDia.map((dia) => dia.dia)).toEqual([
      "2026-11-28", "2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04",
    ]);
    expect(m.comparavel).toBe(true);
  });

  it("conta perguntas sem as devolvidas, pessoas ativas distintas e cadastros", () => {
    const { kpis, porDia } = metricas();
    expect(kpis.perguntas).toEqual({ atual: 2, anterior: 1 });
    expect(kpis.pessoasAtivas).toEqual({ atual: 2, anterior: 1 });
    expect(kpis.cadastros).toEqual({ atual: 2, anterior: 1 });
    // Hoje: 2 reservadas, 1 devolvida. O desafio não conta como pergunta.
    expect(porDia.at(-1)).toMatchObject({ perguntas: 1, erros: 2 });
    expect(porDia[2]).toMatchObject({ dia: "2026-11-30", perguntas: 1 });
    expect(porDia[1]).toMatchObject({ dia: "2026-11-29", cadastros: 1 });
  });

  it("taxa de erro é falha do tutor por pergunta reservada, com uma casa", () => {
    expect(metricas().kpis.taxaErro).toEqual({ atual: 33.3, anterior: 0 });
  });

  it("receita por período e por dia; conversão olha quem se cadastrou na janela e pagou até o fim dela", () => {
    const m = metricas();
    expect(m.kpis.receitaCentavos).toEqual({ atual: 1900, anterior: 3900 });
    expect(m.porDia[4]).toMatchObject({ dia: "2026-12-02", receitaCentavos: 1900, pagamentos: 1 });
    // Atual: ana (pagou) e carla (não) → 50%. Anterior: beto pagou dentro da janela → 100%.
    expect(m.kpis.conversao).toEqual({ atual: 50, anterior: 100 });
  });

  it("uso por hora em horário de Brasília", () => {
    const { porHora } = metricas();
    expect(porHora).toHaveLength(24);
    expect(porHora[10]).toBe(2);
    expect(porHora[23]).toBe(1);
    expect(porHora.reduce((soma, n) => soma + n, 0)).toBe(3);
  });

  it("agrupa os erros por tipo e detalhe, do mais frequente", () => {
    expect(metricas().topErros).toEqual([
      { tipo: "gateway", detalhe: "triagem: HTTP 503", n: 2 },
      { tipo: "tutor-falha", detalhe: "chat:timeout", n: 1 },
    ]);
  });

  it("lê os registros de modelo e ignora detalhe fora do formato", () => {
    const { modelos } = metricas();
    expect(modelos).toMatchObject({ chamadas: 2, falhas: 1, msMedio: 1000 });
    expect(modelos.porModelo).toEqual([
      { modelo: "kafox/a", chamadas: 1, falhas: 0, msMedio: 1200 },
      { modelo: "kafox/b", chamadas: 1, falhas: 1, msMedio: 800 },
    ]);
    expect(modelos.porDia.at(-1)).toEqual({ dia: "2026-12-04", chamadas: 1, falhas: 0, msMedio: 1200 });
    expect(modelos.porDia.at(-2)).toEqual({ dia: "2026-12-03", chamadas: 1, falhas: 1, msMedio: 800 });
  });

  it("sem histórico do período anterior, só a receita compara", () => {
    const m = metricas(AGORA - 10 * 86_400_000);
    expect(m.comparavel).toBe(false);
    expect(m.kpis.perguntas.anterior).toBeNull();
    expect(m.kpis.conversao.anterior).toBeNull();
    expect(m.kpis.receitaCentavos.anterior).toBe(3900);
  });

  it("planos e assinantes vêm do retrato de agora", () => {
    const m = metricas();
    expect(m.porPlano).toEqual({ livre: 2, estudo: 1, foco: 0, tutor: 1 });
    expect(m.assinantes).toEqual({ estudo: 1, foco: 0, tutor: 1, total: 2 });
  });

  it("90 dias tem 90 barras e nenhuma pergunta some na soma", () => {
    const m = calcularMetricas({ registros: REGISTROS, pagamentos: PAGAMENTOS, pessoas: PESSOAS, historicoDesde: 0 }, 90, AGORA);
    expect(m.porDia).toHaveLength(90);
    expect(m.porDia.reduce((soma, dia) => soma + dia.perguntas, 0)).toBe(m.kpis.perguntas.atual! + 0);
  });
});

describe("ajudantes das métricas", () => {
  it("dia e hora de São Paulo sem horário de verão", () => {
    expect(new Date(inicioDoDiaSp(Date.parse("2026-12-04T02:30:00.000Z"))).toISOString()).toBe("2026-12-03T03:00:00.000Z");
    expect(new Date(inicioDoDiaSp(Date.parse("2026-12-04T03:00:00.000Z"))).toISOString()).toBe("2026-12-04T03:00:00.000Z");
    expect(horaSp(Date.parse("2026-12-04T02:59:00.000Z"))).toBe(23);
    expect(horaSp(Date.parse("2026-12-04T03:00:00.000Z"))).toBe(0);
  });

  it("período aceita só 7, 30 e 90 (padrão 30)", () => {
    expect(periodoDe(null)).toBe(30);
    expect(periodoDe("7")).toBe(7);
    expect(periodoDe("90")).toBe(90);
    expect(periodoDe("14")).toBeNull();
    expect(periodoDe("7.0x")).toBeNull();
  });

  it("variação relativa e em pontos percentuais", () => {
    expect(variacao({ atual: 2, anterior: 1 })).toEqual({ direcao: "sobe", pct: 100 });
    expect(variacao({ atual: 1, anterior: 2 })).toEqual({ direcao: "desce", pct: 50 });
    expect(variacao({ atual: 0, anterior: 0 })).toEqual({ direcao: "igual", pct: 0 });
    expect(variacao({ atual: 3, anterior: 0 })).toEqual({ direcao: "novo", pct: null });
    expect(variacao({ atual: 3, anterior: null })).toBeNull();
    expect(variacao({ atual: 33.3, anterior: 0 }, true)).toEqual({ direcao: "sobe", pct: 33.3 });
    expect(variacao({ atual: 10, anterior: 12.5 }, true)).toEqual({ direcao: "desce", pct: 2.5 });
    expect(percentual(1, 3)).toBe(33.3);
    expect(percentual(1, 0)).toBeNull();
  });

  it("detalhe de modelo no formato função|modelo|ms|resultado|nível", () => {
    expect(lerDetalheModelo("chat|kafox/a|1200|ok|yoka-pro")).toEqual({ funcao: "chat", modelo: "kafox/a", ms: 1200, ok: true, tier: "yoka-pro" });
    expect(lerDetalheModelo("triagem|kafox/b|5|falha|-")).toMatchObject({ ok: false, tier: null });
    expect(lerDetalheModelo("chat|kafox/a|-3|ok|-")).toBeNull();
    expect(lerDetalheModelo("chat|kafox/a|10|talvez|-")).toBeNull();
    expect(lerDetalheModelo("chat|kafox/a|10|ok")).toBeNull();
  });
});