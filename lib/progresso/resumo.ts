import { paraRevisar } from "@/lib/cartoes/revisao";
import type { ChatPublico } from "@/lib/diario/diario";
import type { Perfil } from "@/lib/diario/perfil";
import { rotinaValeHoje } from "@/lib/rotina/dias";

// Resumo de progresso de um chat: pendências, contagens e média das provas por mês.
// en-CA porque formata como AAAA-MM, que ordena como texto.
const mesEmBrasilia = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit",
});

function chaveDoMes(instante: number): string | null {
  const partes = mesEmBrasilia.formatToParts(new Date(instante));
  const ano = partes.find((parte) => parte.type === "year")?.value;
  const mes = partes.find((parte) => parte.type === "month")?.value;
  return ano && mes ? `${ano}-${mes}` : null;
}

export function resumirProgresso(chat: ChatPublico, rotina?: Pick<Perfil, "rotinaTexto" | "rotinaDias">, agora = Date.now()) {
  const provasCorrigidas = chat.provas.filter((prova) => prova.resultados && prova.score !== null);
  const provasAbertas = chat.provas.filter((prova) => !prova.resultados || prova.score === null);
  const periodos = new Map<string, { mes: string; provas: number; soma: number }>();
  let correcoesSemData = 0;

  for (const prova of provasCorrigidas) {
    if (!prova.items.length) continue;
    const instante = Date.parse(prova.correctedAt ?? "");
    if (!Number.isFinite(instante)) {
      correcoesSemData += 1;
      continue;
    }
    const mes = chaveDoMes(instante);
    if (!mes) continue;
    const periodo = periodos.get(mes) ?? { mes, provas: 0, soma: 0 };
    periodo.provas += 1;
    // Soma a fração de acerto (0 a 1) de cada prova; a média do mês sai disso.
    periodo.soma += (prova.score ?? 0) / prova.items.length;
    periodos.set(mes, periodo);
  }

  // Só os dois meses mais recentes, para comparar com o anterior.
  const ultimosPeriodos = [...periodos.values()]
    .sort((a, b) => b.mes.localeCompare(a.mes))
    .slice(0, 2)
    .map(({ mes, provas, soma }) => ({ mes, provas, media: soma / provas }));
  const mediaProvas = provasCorrigidas.length
    ? provasCorrigidas.reduce((soma, prova) => soma + (prova.score ?? 0) / Math.max(1, prova.items.length), 0) / provasCorrigidas.length
    : null;
  const explicacoes = chat.messages.filter((mensagem) => mensagem.turn?.mode === "explicar" && !mensagem.turn.provaId).length;
  const desafiosConcluidos = (chat.desafios ?? []).filter((desafio) => desafio.resultados && desafio.score !== null).length;
  const mapa = { novo: 0, estudando: 0, firme: 0 };
  for (const no of chat.mindMap) mapa[no.mastery] += 1;

  return {
    chatId: chat.id,
    atualizadoEm: chat.updatedAt,
    // Pergunta de recorte não conta como início: o estudo ainda não começou.
    iniciado: chat.messages.some((mensagem) => mensagem.role === "tutor"
      && (!mensagem.turn || mensagem.turn.mode === "explicar" || mensagem.turn.mode === "corrigir"))
      || chat.provas.length > 0 || chat.cartoes.length > 0 || chat.mindMap.length > 0 || (chat.desafios?.length ?? 0) > 0,
    aguardandoRecorte: chat.messages.some((mensagem) => mensagem.role === "tutor" && mensagem.turn?.mode === "perguntar"),
    pendencias: {
      cartoesVencidos: paraRevisar(chat.cartoes, agora).length,
      provasSemCorrecao: provasAbertas.length,
      provaRecenteId: provasAbertas.at(-1)?.id ?? null,
      rotinaHoje: Boolean(rotina?.rotinaTexto && rotinaValeHoje(rotina.rotinaDias, agora)),
      rotinaTexto: rotina?.rotinaTexto ?? "",
    },
    registrado: {
      explicacoes,
      provasCorrigidas: provasCorrigidas.length,
      mediaProvas,
      cartoesCriados: chat.cartoes.length,
      desafiosConcluidos,
    },
    mapa: { total: chat.mindMap.length, ...mapa },
    periodos: ultimosPeriodos,
    // Diferença em pontos percentuais entre o mês mais recente e o anterior.
    variacaoPontos: ultimosPeriodos.length === 2
      ? Math.round((ultimosPeriodos[0]!.media - ultimosPeriodos[1]!.media) * 100)
      : null,
    correcoesSemData,
    provas: chat.provas.slice().reverse().map((prova) => ({
      id: prova.id,
      criadaEm: prova.createdAt,
      corrigidaEm: prova.resultados && prova.score !== null ? prova.correctedAt ?? null : null,
      corrigida: Boolean(prova.resultados && prova.score !== null),
      acertos: prova.resultados && prova.score !== null ? prova.score : null,
      questoes: prova.items.length,
    })),
  };
}

export type ProgressoChat = ReturnType<typeof resumirProgresso>;
