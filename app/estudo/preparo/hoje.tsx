"use client";

import { BookX, CalendarDays, ClipboardCheck, GraduationCap, PenLine, Target, TrendingUp } from "lucide-react";
import type { ResumoPreparo } from "@/lib/preparo/resumo";
import { rotuloDaTroca } from "@/lib/redacao/semana";
import { Contador } from "../../ui/contador";
import { Interruptor } from "../../ui/interruptor";
import { IconeChama } from "../ofensiva";
import { Barra, Contagem, Ponto, corDaMateria, dataCurta, nomeDaMateria, textoDias, type AbaPreparo } from "./comum";
import css from "./preparo.module.css";

type Props = {
  resumo: ResumoPreparo;
  nome: string;
  irPara: (aba: AbaPreparo) => void;
  abrirMateria: (chave: string, materia: string) => void;
  escolherProva: () => void;
  marcarItem: (id: string, feito: boolean) => void;
  consentir: (ligado: boolean) => void;
};

function saudacao(): string {
  const hora = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hourCycle: "h23", timeZone: "America/Sao_Paulo" }).format(new Date()));
  return hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
}

const TAMANHO_ROTULO: Record<number, string> = { 10: "rápida", 20: "média", 30: "completa" };

export function Hoje({ resumo, nome, irPara, abrirMateria, escolherProva, marcarItem, consentir }: Props) {
  const [principal, ...outras] = resumo.provas;
  const meta = resumo.meta;
  const metaPct = meta.total ? Math.round((meta.feitos / meta.total) * 100) : 0;
  const doMes = resumo.desempenho.mes.materias.length > 0;
  const desempenho = doMes ? resumo.desempenho.mes : resumo.desempenho.geral;
  const provasDoDia = resumo.simulado.provas;

  return (
    <>
      <div className={css.saudacao}>
        <div>
          <h1>{saudacao()}{nome ? `, ${nome.split(" ")[0]}` : ""}.</h1>
          <p>{resumo.ofensiva.hojeConta ? "Hoje já contou na sua ofensiva. Bora manter." : "Uma resposta no chat, um simulado ou um item feito já contam o dia."}</p>
        </div>
      </div>

      {principal ? (
        <section className={css.destaque} aria-label="Sua próxima prova">
          <div className={css.destaqueNumero}>
            {principal.dias !== null && principal.dias > 0 ? <Contador valor={principal.dias} /> : textoDias(principal.dias)}
            {principal.dias !== null && principal.dias > 0 ? <small>{principal.dias === 1 ? "dia" : "dias"}</small> : null}
          </div>
          <div className={css.destaqueTexto}>
            <strong>{principal.sigla}{principal.sigla !== principal.nome ? ` · ${principal.nome}` : ""}</strong>
            <span>
              {principal.data ? `${dataCurta(principal.data)}${principal.situacao === "prevista" ? " · data prevista, sai no edital" : ""}` : "Sem data marcada"}
            </span>
            {outras.length ? (
              <div className={css.outrasProvas}>
                {outras.slice(0, 4).map((prova) => <span key={prova.chave}>{prova.sigla} · {textoDias(prova.dias)}</span>)}
              </div>
            ) : null}
          </div>
          <button type="button" className="y-btn" onClick={() => irPara("prova")}>
            <ClipboardCheck size={16} aria-hidden="true" /> Montar prova
          </button>
        </section>
      ) : (
        <section className={css.semProva}>
          <div>
            <strong>Escolha a sua prova</strong>
            <span>ENEM, Fuvest, ITA, EsPCEx e outras. A Yoka mostra quantos dias faltam e ensina o que mais cai.</span>
          </div>
          <button type="button" className="y-btn y-btn--primario" onClick={escolherProva}>
            <GraduationCap size={17} aria-hidden="true" /> Escolher prova
          </button>
        </section>
      )}

      <div className={css.grade3}>
        <section className={`${css.cartao} ${css.indicador}`} aria-label="Ofensiva">
          <span className={css.indicadorTopo}><IconeChama acesa={resumo.ofensiva.hojeConta} tamanho={16} /> Ofensiva</span>
          <span className={css.indicadorValor}><Contador valor={resumo.ofensiva.atual} /><small>{resumo.ofensiva.atual === 1 ? "dia seguido" : "dias seguidos"}</small></span>
          <div className={css.semana} aria-label="Últimos 7 dias">
            {resumo.ofensiva.semana.map((dia) => <span key={dia.dia} data-estudou={dia.estudou} title={dataCurta(dia.dia)} />)}
          </div>
          <span className={css.ajuda}>Recorde: {resumo.ofensiva.recorde} {resumo.ofensiva.recorde === 1 ? "dia" : "dias"}</span>
        </section>
        <section className={`${css.cartao} ${css.indicador}`} aria-label="Meta do dia">
          <span className={css.indicadorTopo}><Target size={16} aria-hidden="true" /> Meta do dia</span>
          <span className={css.indicadorValor}><Contador valor={meta.feitos} /><small>de {meta.total}</small></span>
          <Barra pct={metaPct} cor={metaPct >= 100 ? "var(--verde)" : "var(--rosa)"} />
          <span className={css.ajuda}>
            {meta.tipo === "calendario"
              ? metaPct >= 100 ? "Tudo feito hoje. Mandou bem!" : "Itens de hoje no seu calendário."
              : metaPct >= 100 ? "Meta batida: estudou hoje." : "Faça um simulado, uma prova ou 3 perguntas no chat."}
          </span>
        </section>
        <section className={`${css.cartao} ${css.indicador}`} aria-label="Acertos">
          <span className={css.indicadorTopo}><TrendingUp size={16} aria-hidden="true" /> Acertos<span className={css.soLargo}> (30 dias)</span></span>
          <span className={css.indicadorValor}>{resumo.desempenho.mes.pct !== null ? <><Contador valor={resumo.desempenho.mes.pct} /><small>%</small></> : "–"}</span>
          <Barra pct={resumo.desempenho.mes.pct ?? 0} cor="var(--roxo)" />
          <span className={css.ajuda}>{resumo.desempenho.mes.provas} {resumo.desempenho.mes.provas === 1 ? "prova" : "provas"} · {resumo.desempenho.mes.questoes} {resumo.desempenho.mes.questoes === 1 ? "questão" : "questões"}</span>
        </section>
      </div>

      <div className={css.grade2}>
        <section className={css.cartao}>
          <div className={css.cartaoTopo}>
            <h2 className={css.cartaoTitulo}><ClipboardCheck size={17} aria-hidden="true" /> Simulado do dia</h2>
            <button type="button" className={css.cartaoAcao} onClick={() => irPara("simulado")}>Abrir</button>
          </div>
          <p className={css.ajuda} style={{ marginBottom: 12 }}>As mesmas provas para todo mundo hoje, no estilo dos vestibulares.</p>
          <div className={css.chips}>
            {[10, 20, 30].map((tamanho) => {
              const prova = provasDoDia.find((item) => item.tamanho === tamanho);
              const rotulo = prova?.entregue ? "feita" : prova?.status === "pronta" ? TAMANHO_ROTULO[tamanho] : prova?.status === "falhou" ? "em breve" : "preparando";
              return (
                <button key={tamanho} type="button" className={css.chip} onClick={() => irPara("simulado")} aria-label={`Prova de ${tamanho} questões, ${rotulo}`}>
                  <strong>{tamanho}</strong> questões · {rotulo}
                </button>
              );
            })}
          </div>
          {resumo.temaSemana ? (
            <button type="button" className={`${css.cartaoAcao} ${css.linkRedacao}`} onClick={() => irPara("redacao")}>
              <PenLine size={14} aria-hidden="true" />
              <span>Redação da semana: {resumo.temaSemana.titulo} <small style={{ fontWeight: 500, color: "var(--t3)" }}>· {rotuloDaTroca(resumo.temaSemana.dias)}</small></span>
            </button>
          ) : null}
        </section>

        <section className={css.cartao}>
          <div className={css.cartaoTopo}>
            <h2 className={css.cartaoTitulo}><CalendarDays size={17} aria-hidden="true" /> Hoje no calendário</h2>
            <button type="button" className={css.cartaoAcao} onClick={() => irPara("calendario")}>Ver mês</button>
          </div>
          {resumo.agenda.hoje.length ? (
            <div className={css.agenda}>
              {resumo.agenda.hoje.map((item) => (
                <label key={item.id} className={css.agendaItem} data-feito={item.feito}>
                  <input type="checkbox" className={css.caixa} checked={item.feito} onChange={(evento) => marcarItem(item.id, evento.currentTarget.checked)} />
                  <span className={css.agendaTitulo}>{item.titulo}</span>
                  <span className={css.agendaMeta}>{item.materia ? nomeDaMateria(item.materia) : ""}{item.minutos ? ` · ${item.minutos} min` : ""}</span>
                </label>
              ))}
            </div>
          ) : (
            <p className={css.vazio}>
              Nada marcado para hoje.{" "}
              <button type="button" className={css.cartaoAcao} onClick={() => irPara("calendario")}>Montar meu plano</button>
            </p>
          )}
        </section>
      </div>

      {resumo.provas.length ? (
        <section className={css.cartao}>
          <div className={css.cartaoTopo}>
            <h2 className={css.cartaoTitulo}><GraduationCap size={17} aria-hidden="true" /> Suas provas</h2>
            <button type="button" className={css.cartaoAcao} onClick={escolherProva}>+ Prova</button>
          </div>
          <div className={css.provasLista}>
            {resumo.provas.map((prova) => (
              <div key={prova.chave} className={css.provaLinha}>
                <div className={css.provaLinhaTopo}>
                  <div>
                    <strong>{prova.sigla}</strong>
                    <small>{prova.data ? `${dataCurta(prova.data)}${prova.situacao === "prevista" ? " (prevista)" : ""}` : "sem data"}</small>
                  </div>
                  <Contagem dias={prova.dias} />
                </div>
                <div className={css.chips}>
                  {prova.materias.map((materia) => {
                    const quantos = prova.chats.filter((chat) => chat.materia === materia).length;
                    return (
                      <button key={materia} type="button" className={css.chip} onClick={() => abrirMateria(prova.chave, materia)} title={quantos ? `${quantos} ${quantos === 1 ? "conversa" : "conversas"}` : "Começar a estudar"}>
                        <Ponto cor={corDaMateria(materia)} /> {nomeDaMateria(materia)}{quantos ? <small className={css.chipConta}>{quantos}</small> : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <div className={css.grade2}>
        <section className={css.cartao}>
          <div className={css.cartaoTopo}>
            <h2 className={css.cartaoTitulo}>
              <TrendingUp size={17} aria-hidden="true" /> Desempenho por matéria
              {!doMes && desempenho.materias.length ? <small style={{ fontWeight: 500, color: "var(--t3)" }}>(desde o início)</small> : null}
            </h2>
          </div>
          {desempenho.materias.length ? (
            <div className={css.materias}>
              {desempenho.materias.slice(0, 8).map((materia) => (
                <div key={materia.materia} className={css.materiaLinha}>
                  <span>{materia.nome}</span>
                  <Barra pct={materia.pct} cor={materia.cor} />
                  <span>{materia.pct}%</span>
                </div>
              ))}
              {desempenho.temasFracos.length ? (
                <p className={css.ajuda}>Para revisar: {desempenho.temasFracos.slice(0, 3).map((tema) => tema.tema).join(", ")}.</p>
              ) : null}
            </div>
          ) : (
            <p className={css.vazio}>Faça um simulado ou uma prova da Livraria para ver onde você vai bem e onde revisar.</p>
          )}
        </section>

        <section className={css.cartao}>
          <div className={css.cartaoTopo}>
            <h2 className={css.cartaoTitulo}><BookX size={17} aria-hidden="true" /> Caderno de erros</h2>
            {resumo.erros.total ? <button type="button" className={css.cartaoAcao} onClick={() => irPara("erros")}>Refazer</button> : null}
          </div>
          {resumo.erros.total ? (
            <>
              <span className={css.indicadorValor}><Contador valor={resumo.erros.pendentes} /><small>{resumo.erros.pendentes === 1 ? "questão para refazer" : "questões para refazer"}</small></span>
              <p className={css.ajuda} style={{ marginTop: 10 }}>Errou no simulado? A questão vem para cá. Acertou ao refazer, ela sai da lista.</p>
            </>
          ) : (
            <p className={css.vazio}>Sem erros guardados ainda. Eles aparecem aqui depois de cada simulado.</p>
          )}
          {resumo.redacao ? (
            <p className={css.ajuda} style={{ marginTop: 12 }}>
              Última redação: <strong style={{ color: "var(--t1)" }}>{resumo.redacao.total}</strong> pontos.{" "}
              <button type="button" className={css.cartaoAcao} onClick={() => irPara("redacao")}>Escrever outra</button>
            </p>
          ) : null}
        </section>
      </div>

      {!resumo.consenteResumoGeral ? (
        <section className={css.consentimento}>
          <Interruptor ligado={false} mudar={consentir} descricao="Entram só os assuntos dos seus chats (como “Estequiometria”), sem seu nome e sem o texto das conversas. Um tema só conta quando aparece em pelo menos 3 pessoas. Dá para desligar em Configuração.">
            Ajudar a montar o simulado do dia com os temas que estou estudando
          </Interruptor>
        </section>
      ) : null}
    </>
  );
}
