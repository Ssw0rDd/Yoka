"use client";

import { ArrowDownRight, ArrowRight, ArrowUpRight, BookOpenCheck, CalendarCheck, ClipboardList, Layers, Lightbulb, RotateCcw, Trophy, Waypoints } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { Contador } from "@/app/ui/contador";
import { BarrasDeitadas, GraficoBarras, type Barra } from "@/app/ui/grafico-barras";
import { ErroApi } from "@/lib/cliente/api";
import type { ProgressoChat } from "@/lib/progresso/resumo";
import type { PainelProps } from "../contrato";
import { Erro, Secao, Vazio, dataDe } from "./comum";
import estilo from "./painel.module.css";

const porcento = (n: number) => `${Math.round(n)}%`;
const nomeMes = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
const umDecimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

function mesLegivel(chave: string): string {
  const [ano, mes] = chave.split("-").map(Number);
  if (!ano || !mes) return chave;
  const texto = nomeMes.format(new Date(Date.UTC(ano, mes - 1, 15)));
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

async function lerProgresso(chatId: string, signal: AbortSignal): Promise<ProgressoChat> {
  const resposta = await fetch(`/api/progresso?chatId=${encodeURIComponent(chatId)}`, { cache: "no-store", signal });
  const corpo = (await resposta.json().catch(() => null)) as { progresso?: ProgressoChat; error?: { code?: string; message?: string } } | null;
  if (!resposta.ok || !corpo?.progresso) {
    throw new ErroApi(corpo?.error?.code ?? "INTERNO", corpo?.error?.message ?? "Não deu para ler o progresso.", resposta.status);
  }
  return corpo.progresso;
}

export function barrasDasProvas(progresso: ProgressoChat): Barra[] {
  const corrigidas = progresso.provas.filter((prova) => prova.corrigida && prova.acertos !== null).slice().reverse();
  return corrigidas.map((prova, indice) => ({
    id: prova.id,
    rotulo: `${indice + 1}ª`,
    valor: prova.questoes ? ((prova.acertos ?? 0) / prova.questoes) * 100 : 0,
    cor: "var(--c-progresso)",
    detalhe: `${umDecimal.format(prova.acertos ?? 0)} de ${prova.questoes}${prova.corrigidaEm ? ` · ${dataDe(prova.corrigidaEm)}` : ""}`,
  }));
}

export function AbaProgresso({ chat, mudarAba }: Pick<PainelProps, "chat" | "mudarAba">) {
  const [estado, setEstado] = useState<{ chave: string; progresso: ProgressoChat | null; erro: string }>({ chave: "", progresso: null, erro: "" });
  const [tentativa, setTentativa] = useState(0);
  const chave = `${chat.id}:${chat.updatedAt}`;

  useEffect(() => {
    const controle = new AbortController();
    lerProgresso(chat.id, controle.signal)
      .then((progresso) => setEstado({ chave, progresso, erro: "" }))
      .catch((erro: unknown) => {
        if (controle.signal.aborted) return;
        setEstado((anterior) => ({ chave, progresso: anterior.progresso, erro: erro instanceof ErroApi ? erro.message : "Não deu para ler o progresso." }));
      });
    return () => controle.abort();
  }, [chat.id, chave, tentativa]);

  const progresso = estado.progresso && estado.progresso.chatId === chat.id ? estado.progresso : null;

  if (!progresso) {
    return estado.erro ? (
      <div className={estilo.pilha}>
        <Erro texto={estado.erro} />
        <div className={estilo.acoes}>
          <button
            type="button"
            className="y-btn y-btn--suave y-btn--sm"
            onClick={() => {
              setEstado((anterior) => ({ ...anterior, erro: "" }));
              setTentativa((n) => n + 1);
            }}
          >
            <RotateCcw size={15} aria-hidden="true" /> Tentar de novo
          </button>
        </div>
      </div>
    ) : (
      <div className={estilo.pilha} aria-busy="true">
        <div className={estilo.kpis}>
          {Array.from({ length: 6 }, (_, i) => <div key={i} className={`y-esqueleto ${estilo.kpiEsqueleto}`} />)}
        </div>
        <div className={`y-esqueleto ${estilo.graficoEsqueleto}`} />
      </div>
    );
  }

  if (!progresso.iniciado) {
    return (
      <Vazio ferramenta="progresso" titulo="O progresso começa na primeira explicação">
        {progresso.aguardandoRecorte
          ? "O tutor fez uma pergunta de recorte no chat. Responda para a aula começar."
          : "Faça uma pergunta no chat. Explicações, provas, cartões e desafios entram aqui."}
      </Vazio>
    );
  }

  const r = progresso.registrado;
  const kpis = [
    { Icone: Lightbulb, rotulo: "Explicações", valor: r.explicacoes, formatar: undefined },
    { Icone: ClipboardList, rotulo: "Provas corrigidas", valor: r.provasCorrigidas, formatar: undefined },
    { Icone: BookOpenCheck, rotulo: "Média nas provas", valor: r.mediaProvas === null ? null : r.mediaProvas * 100, formatar: porcento },
    { Icone: Layers, rotulo: "Cartões", valor: r.cartoesCriados, formatar: undefined },
    { Icone: Trophy, rotulo: "Desafios", valor: r.desafiosConcluidos, formatar: undefined },
    { Icone: Waypoints, rotulo: "Ramos no mapa", valor: progresso.mapa.total, formatar: undefined },
  ];
  const notas = barrasDasProvas(progresso);
  const p = progresso.pendencias;
  const pendencias = [
    p.cartoesVencidos > 0 ? { id: "cartoes", texto: `${p.cartoesVencidos} ${p.cartoesVencidos === 1 ? "cartão vencido" : "cartões vencidos"}`, ir: () => mudarAba("cartoes") } : null,
    p.provasSemCorrecao > 0 ? { id: "prova", texto: `${p.provasSemCorrecao} ${p.provasSemCorrecao === 1 ? "prova sem entrega" : "provas sem entrega"}`, ir: () => mudarAba("prova") } : null,
  ].filter((item): item is { id: string; texto: string; ir: () => void } => item !== null);
  const meses: Barra[] = progresso.periodos.slice().reverse().map((periodo) => ({
    id: periodo.mes,
    rotulo: mesLegivel(periodo.mes),
    valor: periodo.media * 100,
    cor: "var(--c-progresso)",
    detalhe: `${periodo.provas} ${periodo.provas === 1 ? "prova" : "provas"}`,
  }));
  const variacao = progresso.variacaoPontos;
  const dominio: Barra[] = [
    { id: "firme", rotulo: "Firme", valor: progresso.mapa.firme, cor: "var(--verde)" },
    { id: "estudando", rotulo: "Estudando", valor: progresso.mapa.estudando, cor: "var(--amarelo)" },
    { id: "novo", rotulo: "Novo", valor: progresso.mapa.novo, cor: "var(--roxo)" },
  ];

  return (
    <div className={estilo.pilha}>
      {pendencias.length || p.rotinaHoje ? (
        <section className={`${estilo.pendencias} y-entra`} aria-label="Pendências">
          {p.rotinaHoje ? (
            <p className={estilo.rotina}><CalendarCheck size={16} aria-hidden="true" /> Hoje é dia da sua rotina: {p.rotinaTexto}</p>
          ) : null}
          {pendencias.map((item, indice) => (
            <button key={item.id} type="button" className={`${estilo.pendencia} y-entra-lado`} style={{ "--i": indice } as CSSProperties} onClick={item.ir}>
              <span className={estilo.pendenciaPonto} aria-hidden="true" />
              {item.texto}
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          ))}
        </section>
      ) : null}

      <div className={estilo.kpis}>
        {kpis.map(({ Icone, rotulo, valor, formatar }, indice) => (
          <div key={rotulo} className={`${estilo.kpi} y-entra-escala`} style={{ "--i": indice } as CSSProperties}>
            <Icone size={16} aria-hidden="true" />
            <strong>{valor === null ? "—" : <Contador valor={valor} formatar={formatar} />}</strong>
            <span>{rotulo}</span>
          </div>
        ))}
      </div>

      <Secao titulo="Notas das provas" i={2}>
        <GraficoBarras
          titulo="Acerto por prova"
          descricao="Porcentagem de acerto em cada prova corrigida, da mais antiga à mais recente."
          dados={notas}
          formatar={porcento}
          altura={180}
          vazio="Entregue uma prova para ver a primeira barra."
        />
      </Secao>

      {meses.length ? (
        <Secao
          titulo="Mês a mês"
          i={3}
          extra={variacao === null ? null : (
            <span className={estilo.variacao} data-sinal={variacao > 0 ? "mais" : variacao < 0 ? "menos" : "igual"}>
              {variacao > 0 ? <ArrowUpRight size={14} aria-hidden="true" /> : variacao < 0 ? <ArrowDownRight size={14} aria-hidden="true" /> : null}
              {variacao > 0 ? "+" : ""}{variacao} pontos
            </span>
          )}
        >
          <BarrasDeitadas titulo="Média por mês" dados={meses} formatar={porcento} />
          <p className={estilo.nota}>A dificuldade das provas muda de uma para outra; a variação não mede aprendizagem sozinha.</p>
        </Secao>
      ) : null}

      {progresso.mapa.total ? (
        <Secao titulo="Domínio no mapa" i={4}>
          <BarrasDeitadas titulo="Ramos por domínio" dados={dominio} />
        </Secao>
      ) : null}
    </div>
  );
}
