"use client";

import {
  Activity, AlertTriangle, CreditCard, Crown, Megaphone, MessageCircleQuestion, Percent, UserPlus, Users, Wallet, Wrench, type LucideIcon,
} from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { manutencaoAtiva } from "@/lib/admin/manutencao";
import { variacao, type Kpi as ValorKpi, type Metricas, type Periodo } from "@/lib/admin/metricas";
import { rotuloDoNivel } from "@/lib/admin/nivel";
import { Contador } from "@/app/ui/contador";
import { BarrasDeitadas, GraficoBarras } from "@/app/ui/grafico-barras";
import { Segmento } from "@/app/ui/segmento";
import { useRecurso } from "./api";
import { dia, emReais, emReaisCurto, NOME_PLANO, quando } from "./formato";
import { SecaoModelos } from "./modelos";
import { ErroCarga, Esqueleto } from "./partes";
import { cadastrosDoPeriodo, perguntasDoPeriodo, pessoasPorPlano, receitaDoPeriodo, registrosPorTipo, topErros, usoPorHora } from "./series";
import type { EstadoAdmin } from "./tipos";
import estilo from "./admin.module.css";

const OPCOES_PERIODO: { valor: `${Periodo}`; rotulo: string }[] = [
  { valor: "7", rotulo: "7 dias" },
  { valor: "30", rotulo: "30 dias" },
  { valor: "90", rotulo: "90 dias" },
];

const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const inteiro = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const emPercentual = (n: number) => `${decimal.format(Math.round(n * 10) / 10)}%`;

// Seta de variação contra o período anterior de mesmo tamanho. A cor diz se é bom ou ruim;
// o texto para leitor de tela diz a direção e o tamanho.
export function Delta({ kpi, dias, bomQuandoSobe = true, emPontos = false }: {
  kpi: ValorKpi;
  dias: number;
  bomQuandoSobe?: boolean;
  emPontos?: boolean;
}) {
  const v = variacao(kpi, emPontos);
  const base = `os ${dias} dias anteriores`;
  if (!v) {
    return <span className={estilo.delta} data-tom="neutro" title="O histórico guardado não cobre o período anterior.">sem base para comparar</span>;
  }
  if (v.direcao === "igual") {
    return (
      <span className={estilo.delta} data-tom="neutro">
        <span aria-hidden="true">= igual</span>
        <span className="sr-only">Igual a {base}.</span>
      </span>
    );
  }
  // "novo" é subir de zero, sem percentual.
  const sobe = v.direcao === "sobe" || v.direcao === "novo";
  const bom = sobe === bomQuandoSobe;
  const tamanho = v.pct === null ? "novo" : emPontos ? `${decimal.format(v.pct)} p.p.` : `${decimal.format(v.pct)}%`;
  return (
    <span className={estilo.delta} data-tom={bom ? "bom" : "ruim"}>
      <span aria-hidden="true">{sobe ? "▲" : "▼"} {tamanho}</span>
      <span className="sr-only">
        {v.direcao === "novo" ? `Subiu de zero em relação a ${base}.` : `${sobe ? "Subiu" : "Caiu"} ${tamanho} em relação a ${base}.`}
      </span>
    </span>
  );
}

function Kpi({ indice, titulo, valor, Icone, cor, nota, formatar, delta }: {
  indice: number;
  titulo: string;
  valor: number | null;
  Icone: LucideIcon;
  cor: string;
  nota: ReactNode;
  formatar?: (n: number) => string;
  delta?: ReactNode;
}) {
  return (
    <article className={`${estilo.kpi} y-entra`} style={{ "--i": indice, "--kpi-cor": cor } as CSSProperties}>
      <div className={estilo.kpiTopo}>
        <span>{titulo}</span>
        <span className={estilo.kpiIcone}><Icone size={16} aria-hidden="true" /></span>
      </div>
      {valor === null ? (
        <span className={estilo.kpiValor} title="Sem base no período">—</span>
      ) : (
        <Contador valor={valor} formatar={formatar} className={estilo.kpiValor} />
      )}
      {delta ? <span className={estilo.kpiDelta}>{delta}</span> : null}
      <span className={estilo.kpiNota}>{nota}</span>
    </article>
  );
}

function Cartao({ indice, children }: { indice: number; children: ReactNode }) {
  return (
    <div className={`${estilo.painelCartao} y-entra`} style={{ "--i": indice } as CSSProperties}>
      {children}
    </div>
  );
}

// Números e gráficos do período. Sem efeitos: recebe a resposta pronta do servidor.
export function PainelMetricas({ metricas, atualizando = false }: { metricas: Metricas; atualizando?: boolean }) {
  const { kpis, dias, assinantes } = metricas;
  const somaReceita = metricas.porDia.reduce((soma, item) => soma + item.receitaCentavos, 0);
  const pagamentos = metricas.porDia.reduce((soma, item) => soma + item.pagamentos, 0);
  const agrupado = dias > 31 ? "por semana" : "por dia";
  const comparacao = metricas.comparavel
    ? `Setas comparam com o período anterior de ${dias} dias (desde ${dia(metricas.inicioAnterior)}), até o mesmo horário.`
    : "Os registros duram 90 dias: o período anterior não cabe no histórico, então só a receita tem comparação.";

  return (
    <div className={estilo.metricas} aria-busy={atualizando} data-atualizando={atualizando}>
      <p className={estilo.periodoNota}>{comparacao}</p>
      <section className={estilo.kpisAuto} aria-label={`Números dos últimos ${dias} dias`}>
        <Kpi indice={0} titulo="Pessoas ativas" valor={kpis.pessoasAtivas.atual} Icone={Users} cor="var(--roxo-texto)"
          nota="fizeram ao menos uma pergunta" delta={<Delta kpi={kpis.pessoasAtivas} dias={dias} />} />
        <Kpi indice={1} titulo="Novos cadastros" valor={kpis.cadastros.atual} Icone={UserPlus} cor="var(--verde)"
          nota="e-mail e senha ou Google" delta={<Delta kpi={kpis.cadastros} dias={dias} />} />
        <Kpi indice={2} titulo="Perguntas" valor={kpis.perguntas.atual} Icone={MessageCircleQuestion} cor="var(--azul)"
          nota="sem contar as devolvidas" delta={<Delta kpi={kpis.perguntas} dias={dias} />} />
        <Kpi indice={3} titulo="Erro do tutor" valor={kpis.taxaErro.atual} Icone={AlertTriangle} cor="var(--rosa)" formatar={emPercentual}
          nota={kpis.taxaErro.atual === null ? "ninguém perguntou no período" : "falhas por pergunta feita"}
          delta={<Delta kpi={kpis.taxaErro} dias={dias} bomQuandoSobe={false} emPontos />} />
        <Kpi indice={4} titulo="Receita no período" valor={kpis.receitaCentavos.atual} Icone={Wallet} cor="var(--verde)"
          formatar={(n) => emReais(Math.round(n))} nota={pagamentos === 1 ? "1 pagamento confirmado" : `${inteiro.format(pagamentos)} pagamentos confirmados`}
          delta={<Delta kpi={kpis.receitaCentavos} dias={dias} />} />
        <Kpi indice={5} titulo="Assinantes ativos" valor={assinantes.total} Icone={Crown} cor="var(--amarelo)"
          nota={`${NOME_PLANO.estudo} ${assinantes.estudo} · ${NOME_PLANO.foco} ${assinantes.foco} · ${NOME_PLANO.tutor} ${assinantes.tutor}`} />
        <Kpi indice={6} titulo="Conversão" valor={kpis.conversao.atual} Icone={Percent} cor="var(--rosa)" formatar={emPercentual}
          nota={kpis.conversao.atual === null ? "sem cadastros no período" : "dos cadastros do período já pagaram"}
          delta={<Delta kpi={kpis.conversao} dias={dias} emPontos />} />
      </section>

      <section className={estilo.grade2} aria-label="Uso no período">
        <Cartao indice={2}>
          <GraficoBarras
            titulo="Perguntas"
            descricao={`Perguntas feitas ${agrupado}, já sem as devolvidas.`}
            dados={perguntasDoPeriodo(metricas.porDia)}
            vazio="Ninguém perguntou no período."
          />
        </Cartao>
        <Cartao indice={3}>
          <GraficoBarras
            titulo="Cadastros"
            descricao={`Contas novas ${agrupado}.`}
            dados={cadastrosDoPeriodo(metricas.porDia)}
            vazio="Nenhum cadastro no período."
          />
        </Cartao>
      </section>

      <Cartao indice={4}>
        <GraficoBarras
          titulo="Receita"
          descricao={`${emReais(somaReceita)} no período, ${agrupado} · passe o cursor numa barra para ver o detalhe.`}
          dados={receitaDoPeriodo(metricas.porDia)}
          formatar={emReaisCurto}
          altura={240}
          vazio="Nenhum pagamento confirmado no período."
        />
      </Cartao>

      <section className={estilo.grade2} aria-label="Hábitos e planos">
        <Cartao indice={5}>
          <GraficoBarras
            titulo="Uso por hora do dia"
            descricao="Perguntas por hora, horário de Brasília. O pico fica em rosa."
            dados={usoPorHora(metricas.porHora)}
            altura={200}
            vazio="Sem perguntas para desenhar as horas."
          />
        </Cartao>
        <Cartao indice={6}>
          <GraficoBarras
            titulo="Distribuição de planos"
            descricao="Plano vigente de cada conta agora."
            dados={pessoasPorPlano(metricas.porPlano)}
            altura={200}
            vazio="Nenhuma conta ainda."
          />
        </Cartao>
      </section>

      <Cartao indice={7}>
        <BarrasDeitadas
          titulo="Erros mais frequentes"
          descricao="Falhas do tutor, de modelo, de e-mail e webhooks recusados no período. Só a categoria, nunca o texto da conversa."
          dados={topErros(metricas.topErros)}
          vazio="Nenhum erro no período. Tudo calmo."
        />
      </Cartao>
    </div>
  );
}

// Resumo dos interruptores que a equipe mexe nas outras abas.
function EstadoSistema({ estado, agora }: { estado: EstadoAdmin; agora: number }) {
  const { anuncio, manutencao } = estado;
  const emManutencao = manutencaoAtiva(manutencao, agora);
  return (
    <Cartao indice={9}>
      <h3 style={{ fontSize: 15, marginBottom: 8 }}>Estado do sistema</h3>
      <div className={estilo.sistemaLinha}>
        <Wrench size={16} aria-hidden="true" />
        <span>Manutenção</span>
        <span className="y-badge" data-cor={emManutencao ? "amarelo" : "verde"}>{emManutencao ? "Ligada" : "Desligada"}</span>
      </div>
      <div className={estilo.sistemaLinha}>
        <Megaphone size={16} aria-hidden="true" />
        <span>Anúncio global</span>
        {anuncio ? (
          <span className="y-badge" data-cor={anuncio.nivel === "urgente" ? "rosa" : anuncio.nivel === "aviso" ? "amarelo" : "roxo"}>
            {rotuloDoNivel(anuncio.nivel)} até {quando(anuncio.ate)}
          </span>
        ) : (
          <span className="y-badge" data-cor="verde">Nenhum</span>
        )}
      </div>
      <div className={estilo.sistemaLinha}>
        <Activity size={16} aria-hidden="true" />
        <span>Indicador de atividade</span>
        <span className="y-badge y-badge--sem-ponto">
          {estado.atividadeVisual.indicador === "barras" ? "Barras" : "Pontos"} · {estado.atividadeVisual.movimento === "padrao" ? "padrão" : estado.atividadeVisual.movimento === "suave" ? "suave" : "estático"}
        </span>
      </div>
      <div className={estilo.sistemaLinha}>
        <CreditCard size={16} aria-hidden="true" />
        <span>Descontos ativos</span>
        <span className="y-badge" data-cor={estado.precos.some((preco) => preco.percentual > 0) ? "rosa" : "verde"}>
          {estado.precos.filter((preco) => preco.percentual > 0).map((preco) => `${preco.nome} −${preco.percentual}%`).join(" · ") || "Nenhum"}
        </span>
      </div>
      <div className={estilo.sistemaLinha}>
        <Users size={16} aria-hidden="true" />
        <span>Contas pausadas</span>
        <span className="y-badge" data-cor={estado.visao.bloqueadas ? "amarelo" : "verde"}>{estado.visao.bloqueadas || "Nenhuma"}</span>
      </div>
    </Cartao>
  );
}

// Métricas do período vêm de /api/admin/metricas; o resto, do resumo do painel.
export function AbaVisao({ estado, agora }: { estado: EstadoAdmin; agora: number }) {
  const [periodo, setPeriodo] = useState<`${Periodo}`>("30");
  const recurso = useRecurso<Metricas>(`/api/admin/metricas?dias=${periodo}`);
  const metricas = recurso.dados;

  return (
    <div className={estilo.aba}>
      <div className={estilo.secaoTitulo}>
        <div>
          <h2>Visão geral</h2>
          <p>
            {metricas
              ? `De ${dia(metricas.inicio)} até agora, em dias de São Paulo.`
              : "Números do período escolhido, calculados no servidor."}
          </p>
        </div>
        <Segmento rotulo="Período" valor={periodo} mudar={setPeriodo} opcoes={OPCOES_PERIODO} />
      </div>

      {!metricas && recurso.carregando ? <Esqueleto tipo="painel" /> : null}
      {!metricas && recurso.erro ? <ErroCarga mensagem={recurso.erro} tentar={recurso.recarregar} /> : null}
      {metricas && recurso.erro ? (
        <p className="y-alerta" data-nivel="erro" role="alert">Não deu para atualizar o período: {recurso.erro}</p>
      ) : null}
      {metricas ? <PainelMetricas metricas={metricas} atualizando={recurso.carregando} /> : null}

      <SecaoModelos metricas={metricas} />

      <section className={estilo.grade2}>
        <EstadoSistema estado={estado} agora={agora} />
        <Cartao indice={10}>
          <BarrasDeitadas
            titulo="Registros por tipo"
            descricao="Eventos dos últimos 7 dias."
            dados={registrosPorTipo(estado.registrosPorTipo)}
            vazio="Nenhum registro. Tudo calmo."
          />
        </Cartao>
      </section>
    </div>
  );
}