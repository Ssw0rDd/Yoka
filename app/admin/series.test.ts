import { describe, expect, it } from "vitest";
import { campoLocalDeIso, isoDeCampoLocal } from "./formato";
import { atividadeDaPessoa, perguntasPorPlano, pessoasPorPlano, receitaPorDia, registrosPorTipo } from "./series";
import { resumoDaEntrada } from "./resumo";
import { atividadePorDia } from "@/lib/admin/linha";

describe("séries do painel", () => {
  it("pessoas por plano seguem a ordem fixa e a cor do plano", () => {
    const barras = pessoasPorPlano({ livre: 5, estudo: 2, foco: 0, tutor: 1 });
    expect(barras.map((barra) => [barra.id, barra.valor])).toEqual([["livre", 5], ["estudo", 2], ["foco", 0], ["tutor", 1]]);
    expect(barras[3]!.cor).toBe("var(--p-tutor)");
  });

  it("perguntas de hoje vêm somadas do servidor por plano, com quem estudou", () => {
    const barras = perguntasPorPlano({
      livre: { perguntas: 3, pessoas: 1 },
      estudo: { perguntas: 0, pessoas: 0 },
      foco: { perguntas: 16, pessoas: 2 },
      tutor: { perguntas: 0, pessoas: 0 },
    });
    expect(barras.find((barra) => barra.id === "livre")).toMatchObject({ valor: 3, detalhe: "1 pessoa estudou" });
    expect(barras.find((barra) => barra.id === "foco")).toMatchObject({ valor: 16, detalhe: "2 pessoas estudaram" });
    expect(barras.find((barra) => barra.id === "tutor")!.valor).toBe(0);
  });

  it("receita por dia usa o dia de São Paulo e ignora o que está fora da janela", () => {
    const agora = Date.parse("2026-12-04T15:00:00.000Z");
    const barras = receitaPorDia([
      // 02:30 UTC de 04/12 ainda é 03/12 em São Paulo.
      { em: "2026-12-04T02:30:00.000Z", valorCentavos: 1900 },
      { em: "2026-12-04T13:00:00.000Z", valorCentavos: 3900 },
      { em: "2026-12-04T14:00:00.000Z", valorCentavos: 1900 },
      { em: "2026-10-01T12:00:00.000Z", valorCentavos: 7900 },
      { em: "lixo", valorCentavos: 100 },
    ], agora, 14);
    expect(barras).toHaveLength(14);
    expect(barras.at(-1)).toMatchObject({ id: "2026-12-04", rotulo: "04/12", valor: 58, detalhe: "2 pagamentos" });
    expect(barras.at(-2)).toMatchObject({ id: "2026-12-03", valor: 19, detalhe: "1 pagamento" });
    expect(barras[0]!.id).toBe("2026-11-21");
    expect(barras.reduce((soma, barra) => soma + barra.valor, 0)).toBe(77);
  });

  it("registros por tipo omitem zeros e ordenam do maior", () => {
    const barras = registrosPorTipo({ gateway: 2, reset: 1, turno: 0 });
    expect(barras.map((barra) => [barra.id, barra.valor])).toEqual([["gateway", 2], ["reset", 1]]);
    expect(barras[0]!.rotulo).toBe("Falha de modelo");
  });

  it("atividade de uma pessoa conta 14 dias de São Paulo e separa perguntas de alertas", () => {
    const agora = Date.parse("2026-12-04T15:00:00.000Z");
    const dias = atividadePorDia([
      { em: "2026-12-04T14:00:00.000Z", tipo: "turno", detalhe: "pergunta 2 de 30" },
      { em: "2026-12-04T13:00:00.000Z", tipo: "turno", detalhe: "pergunta devolvida (falha, cancelamento ou recusa)" },
      { em: "2026-12-04T12:00:00.000Z", tipo: "auditoria", detalhe: "foco" },
      // 02:30 UTC de 04/12 ainda é 03/12 em São Paulo.
      { em: "2026-12-04T02:30:00.000Z", tipo: "login-recusado", detalhe: "senha incorreta" },
      { em: "2026-10-01T12:00:00.000Z", tipo: "turno", detalhe: "pergunta 1 de 3" },
    ], agora);
    expect(dias).toHaveLength(14);
    expect(dias.at(-1)).toEqual({ dia: "2026-12-04", total: 3, estudo: 1, alertas: 1 });
    expect(dias.at(-2)).toEqual({ dia: "2026-12-03", total: 1, estudo: 0, alertas: 1 });
    const barras = atividadeDaPessoa(dias);
    expect(barras.at(-1)).toMatchObject({ rotulo: "04/12", valor: 3, detalhe: "1 pergunta · 1 alerta · 1 outro" });
    expect(barras.at(-2)!.cor).toBe("var(--rosa)");
  });

  it("resumo legível de cada linha, sem inventar quando não reconhece", () => {
    const base = { id: "x", em: "2026-12-04T12:00:00.000Z", origem: "registro" as const };
    expect(resumoDaEntrada({ ...base, tipo: "turno", detalhe: "pergunta 3 de 30" })).toBe("Fez a pergunta 3 de 30 do dia");
    expect(resumoDaEntrada({ ...base, tipo: "checkout", detalhe: "criado: foco 3900 centavos" })).toMatch(/^Abriu checkout do Foco \(R\$\s39,00\)$/);
    expect(resumoDaEntrada({ ...base, tipo: "voz", detalhe: "transcrição: 12 KB" })).toBe("Falou com o tutor (áudio de 12 KB)");
    expect(resumoDaEntrada({ ...base, tipo: "gateway", detalhe: "triagem: HTTP 503" })).toBe("Falha de modelo: triagem: HTTP 503");
    expect(resumoDaEntrada(
      { ...base, origem: "auditoria", tipo: "auditoria", acao: "plano", detalhe: "tutor", adminId: "dona" },
      { dona: "Dona" },
    )).toBe("Equipe trocou o plano para Tutor · por Dona");
  });

  it("campo datetime-local ida e volta em São Paulo", () => {
    const iso = isoDeCampoLocal("2026-12-04T18:30");
    expect(iso).toBe("2026-12-04T21:30:00.000Z");
    expect(campoLocalDeIso(iso)).toBe("2026-12-04T18:30");
    expect(isoDeCampoLocal("ontem")).toBeNull();
    expect(campoLocalDeIso(null)).toBe("");
  });
});
