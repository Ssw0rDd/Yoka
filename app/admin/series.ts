import { ROTULO_LOG, TIPOS_LOG, type TipoLog } from "@/lib/admin/log";
import type { DiaAtividade } from "@/lib/admin/linha";
import type { DiaMetrica, Metricas } from "@/lib/admin/metricas";
import type { Pagamento } from "@/lib/planos/pessoa";
import type { IdPlano } from "@/lib/planos/planos";
import type { Barra } from "@/app/ui/grafico-barras";
import { COR_PLANO, FUSO, NOME_PLANO } from "./formato";
import type { UsoHoje } from "./tipos";

export { ROTULO_LOG };

const ORDEM: IdPlano[] = ["livre", "estudo", "foco", "tutor"];

export function pessoasPorPlano(porPlano: Record<IdPlano, number>): Barra[] {
  return ORDEM.map((id) => ({ id, rotulo: NOME_PLANO[id], valor: porPlano[id] ?? 0, cor: COR_PLANO[id] }));
}

// Soma feita no servidor (visao.usoHoje), para o painel não precisar da lista de pessoas.
export function perguntasPorPlano(uso: UsoHoje): Barra[] {
  return ORDEM.map((id) => {
    const gente = uso[id]?.pessoas ?? 0;
    return {
      id,
      rotulo: NOME_PLANO[id],
      valor: uso[id]?.perguntas ?? 0,
      cor: COR_PLANO[id],
      detalhe: gente === 1 ? "1 pessoa estudou" : `${gente} pessoas estudaram`,
    };
  });
}

// AAAA-MM-DD do dia em São Paulo (en-CA formata assim).
function chaveDoDia(instante: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(instante);
}

// Últimos `dias` dias em São Paulo, do mais antigo ao de hoje. Valor em reais.
export function receitaPorDia(pagamentos: Pick<Pagamento, "em" | "valorCentavos">[], agora = Date.now(), dias = 14): Barra[] {
  const chaves: string[] = [];
  for (let passo = dias - 1; passo >= 0; passo -= 1) chaves.push(chaveDoDia(agora - passo * 86_400_000));
  const centavos = new Map(chaves.map((chave) => [chave, 0]));
  const quantos = new Map(chaves.map((chave) => [chave, 0]));
  for (const pagamento of pagamentos) {
    const instante = Date.parse(pagamento.em);
    if (!Number.isFinite(instante)) continue;
    const chave = chaveDoDia(instante);
    if (!centavos.has(chave)) continue;
    centavos.set(chave, (centavos.get(chave) ?? 0) + pagamento.valorCentavos);
    quantos.set(chave, (quantos.get(chave) ?? 0) + 1);
  }
  return chaves.map((chave) => {
    const [, mes, diaMes] = chave.split("-");
    const n = quantos.get(chave) ?? 0;
    return {
      id: chave,
      rotulo: `${diaMes}/${mes}`,
      valor: (centavos.get(chave) ?? 0) / 100,
      cor: "var(--roxo)",
      detalhe: n === 0 ? "nenhum pagamento" : n === 1 ? "1 pagamento" : `${n} pagamentos`,
    };
  });
}

// Contagem já feita no servidor (registrosPorTipo de GET /api/admin).
export function registrosPorTipo(contagem: Partial<Record<TipoLog, number>>): Barra[] {
  return TIPOS_LOG
    .map((tipo) => ({ id: tipo, rotulo: ROTULO_LOG[tipo], valor: contagem[tipo] ?? 0, cor: "var(--rosa)" }))
    .filter((barra) => barra.valor > 0)
    .sort((a, b) => b.valor - a.valor);
}

function plural(n: number, um: string, varios: string) {
  return n === 1 ? `1 ${um}` : `${n} ${varios}`;
}

// Barras da atividade de uma pessoa: total de eventos por dia, com o recorte no balão.
export function atividadeDaPessoa(dias: DiaAtividade[]): Barra[] {
  return dias.map((dia) => {
    const [, mes, diaMes] = dia.dia.split("-");
    const outros = dia.total - dia.estudo - dia.alertas;
    return {
      id: dia.dia,
      rotulo: `${diaMes}/${mes}`,
      valor: dia.total,
      cor: dia.alertas > 0 && dia.alertas >= dia.estudo ? "var(--rosa)" : "var(--roxo)",
      detalhe: [plural(dia.estudo, "pergunta", "perguntas"), plural(dia.alertas, "alerta", "alertas"), plural(outros, "outro", "outros")].join(" · "),
    };
  });
}

// ── Séries da visão geral (GET /api/admin/metricas) ──

type DiaSerie = { dia: string; valor: number; detalhe?: string };

function rotuloDia(dia: string): string {
  const [, mes, diaMes] = dia.split("-");
  return `${diaMes}/${mes}`;
}

// Até 31 dias, uma barra por dia. Em 90 dias, uma barra por semana (a última pode ser parcial),
// para o gráfico não virar um pente ilegível.
export function barrasDoPeriodo(
  dias: DiaSerie[],
  cor: string,
  descrever: (valor: number, quantos: number) => string = (valor) => String(valor),
): Barra[] {
  if (dias.length <= 31) {
    return dias.map((item) => ({ id: item.dia, rotulo: rotuloDia(item.dia), valor: item.valor, cor, detalhe: item.detalhe }));
  }
  const barras: Barra[] = [];
  for (let i = 0; i < dias.length; i += 7) {
    const semana = dias.slice(i, i + 7);
    const valor = semana.reduce((soma, item) => soma + item.valor, 0);
    const primeiro = semana[0]!.dia;
    const ultimo = semana.at(-1)!.dia;
    barras.push({
      id: primeiro,
      rotulo: rotuloDia(primeiro),
      valor,
      cor,
      detalhe: `${rotuloDia(primeiro)} a ${rotuloDia(ultimo)} · ${descrever(valor, semana.length)}`,
    });
  }
  return barras;
}

export function perguntasDoPeriodo(porDia: DiaMetrica[]): Barra[] {
  return barrasDoPeriodo(
    porDia.map((dia) => ({ dia: dia.dia, valor: dia.perguntas, detalhe: plural(dia.erros, "erro", "erros") })),
    "var(--azul)",
    (valor) => plural(valor, "pergunta", "perguntas"),
  );
}

export function cadastrosDoPeriodo(porDia: DiaMetrica[]): Barra[] {
  return barrasDoPeriodo(
    porDia.map((dia) => ({ dia: dia.dia, valor: dia.cadastros })),
    "var(--verde)",
    (valor) => plural(valor, "cadastro", "cadastros"),
  );
}

// Valor em reais (o gráfico formata com emReaisCurto).
export function receitaDoPeriodo(porDia: DiaMetrica[]): Barra[] {
  return barrasDoPeriodo(
    porDia.map((dia) => ({
      dia: dia.dia,
      valor: dia.receitaCentavos / 100,
      detalhe: dia.pagamentos === 0 ? "nenhum pagamento" : plural(dia.pagamentos, "pagamento", "pagamentos"),
    })),
    "var(--roxo)",
    () => "receita da semana",
  );
}

export function usoPorHora(porHora: number[]): Barra[] {
  const pico = Math.max(0, ...porHora);
  return porHora.map((valor, hora) => ({
    id: `h${hora}`,
    rotulo: `${hora}h`,
    valor,
    cor: valor > 0 && valor === pico ? "var(--rosa)" : "var(--azul)",
    detalhe: `${String(hora).padStart(2, "0")}:00 a ${String(hora).padStart(2, "0")}:59`,
  }));
}

export function topErros(erros: Metricas["topErros"]): Barra[] {
  return erros.map((erro) => ({
    id: `${erro.tipo}:${erro.detalhe}`,
    rotulo: `${ROTULO_LOG[erro.tipo] ?? erro.tipo} · ${erro.detalhe || "sem detalhe"}`,
    valor: erro.n,
    cor: erro.tipo === "tutor-falha" ? "var(--rosa)" : "var(--amarelo)",
  }));
}

// Latência média por dia em ms; dias sem chamada ficam zerados.
export function latenciaDoPeriodo(porDia: Metricas["modelos"]["porDia"]): Barra[] {
  if (porDia.length <= 31) {
    return porDia.map((dia) => ({
      id: dia.dia,
      rotulo: rotuloDia(dia.dia),
      valor: dia.msMedio,
      cor: "var(--azul)",
      detalhe: dia.chamadas ? `${plural(dia.chamadas, "chamada", "chamadas")} · ${plural(dia.falhas, "falha", "falhas")}` : "sem chamadas",
    }));
  }
  const barras: Barra[] = [];
  for (let i = 0; i < porDia.length; i += 7) {
    const semana = porDia.slice(i, i + 7);
    const chamadas = semana.reduce((soma, dia) => soma + dia.chamadas, 0);
    // Média ponderada pelas chamadas de cada dia, não média das médias.
    const ms = semana.reduce((soma, dia) => soma + dia.msMedio * dia.chamadas, 0);
    barras.push({
      id: semana[0]!.dia,
      rotulo: rotuloDia(semana[0]!.dia),
      valor: chamadas ? Math.round(ms / chamadas) : 0,
      cor: "var(--azul)",
      detalhe: `${rotuloDia(semana[0]!.dia)} a ${rotuloDia(semana.at(-1)!.dia)} · ${plural(chamadas, "chamada", "chamadas")}`,
    });
  }
  return barras;
}

export function usoPorModeloKafox(porModelo: { modelo: string; chamadas: number; falhas: number; msMedio: number }[]): Barra[] {
  return porModelo
    .filter((item) => item.chamadas > 0)
    .sort((a, b) => b.chamadas - a.chamadas)
    .map((item) => ({
      id: item.modelo,
      rotulo: item.modelo,
      valor: item.chamadas,
      cor: item.falhas / item.chamadas >= 0.2 ? "var(--rosa)" : "var(--roxo)",
      detalhe: `${Math.round((item.falhas / item.chamadas) * 100)}% falhas · ${item.msMedio} ms`,
    }));
}
