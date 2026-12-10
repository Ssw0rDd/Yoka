"use client";

import { ArrowLeft, CalendarClock, Info, PenLine } from "lucide-react";
import { useEffect, useState } from "react";
import { mensagemDe } from "@/lib/cliente/api";
import { apiPreparo, type Redacoes } from "@/lib/cliente/preparo";
import type { Redacao as DadosRedacao } from "@/lib/diario/preparo";
import { linhasEstimadas, MIN_CARACTERES } from "@/lib/redacao/medidas";
import { diaMes, rotuloDaTroca, semanaSeguinte } from "@/lib/redacao/semana";
import { Anel, Barra, Carregando, ErroCarregando, rolarPreparoAoTopo } from "./comum";
import css from "./preparo.module.css";

const COMPETENCIAS = [
  "Norma culta",
  "Tema e repertório",
  "Argumentação",
  "Coesão",
  "Proposta de intervenção",
];
const quando = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" });

const CHAVE_TEXTO = "yoka-redacao";
const CHAVE_TEMA = "yoka-redacao-tema";
type TemaGuardado = { tema: string; semana: string };

function lerTexto(): string {
  try { return localStorage.getItem(CHAVE_TEXTO) ?? ""; } catch { return ""; }
}

function lerTema(): TemaGuardado {
  try {
    const bruto = JSON.parse(localStorage.getItem(CHAVE_TEMA) ?? "null") as Partial<TemaGuardado> | null;
    if (bruto && typeof bruto.tema === "string") return { tema: bruto.tema.slice(0, 200), semana: typeof bruto.semana === "string" ? bruto.semana : "" };
  } catch { }
  return { tema: "", semana: "" };
}

type Props = { avisar: (texto: string, tipo: "ok" | "erro") => void; aoCorrigir: () => void };

export function Redacao({ avisar, aoCorrigir }: Props) {
  const [semanal, setSemanal] = useState<Omit<Redacoes, "redacoes"> | null>(null);
  const [redacoes, setRedacoes] = useState<DadosRedacao[] | null>(null);
  const [guardado, setGuardado] = useState(lerTema);
  const [texto, setTexto] = useState(lerTexto);
  const [enviando, setEnviando] = useState(false);
  const [vendo, setVendo] = useState<DadosRedacao | null>(null);
  const [versao, setVersao] = useState(0);
  const [erro, setErro] = useState("");
  const tema = guardado.tema;
  const temaSemana = semanal?.tema ?? null;
  const inicio = semanal?.semana.inicio ?? "";

  useEffect(() => {
    let vivo = true;
    apiPreparo.redacoes()
      .then(({ redacoes: lista, ...dados }) => {
        if (!vivo) return;
        setErro("");
        setSemanal(dados);
        setRedacoes(lista);
        const temTexto = Boolean(lerTexto().trim());
        setGuardado((atual) => {
          if (atual.tema && !atual.semana) return { ...atual, semana: dados.semana.inicio };
          if (temTexto || (atual.tema && atual.semana === dados.semana.inicio)) return atual;
          return dados.tema ? { tema: dados.tema.titulo, semana: dados.semana.inicio } : atual;
        });
      })
      .catch((falha) => vivo && setErro(mensagemDe(falha, "Não consegui abrir as redações.")));
    return () => {
      vivo = false;
    };
  }, [versao]);

  useEffect(() => {
    if (!semanal?.gerandoTema || semanal.tema) return;
    const timer = window.setTimeout(() => setVersao((valor) => valor + 1), 8000);
    return () => window.clearTimeout(timer);
  }, [semanal]);

  useEffect(() => {
    try { localStorage.setItem(CHAVE_TEXTO, texto); } catch { }
  }, [texto]);

  useEffect(() => {
    try { localStorage.setItem(CHAVE_TEMA, JSON.stringify(guardado)); } catch { }
  }, [guardado]);

  const escolherTema = (novo: string) => setGuardado({ tema: novo, semana: inicio });
  const rascunhoAntigo = Boolean(inicio && guardado.semana && guardado.semana < inicio && texto.trim() && tema.trim() && tema !== temaSemana?.titulo);
  const rascunhoSemTema = Boolean(semanal && texto.trim() && !tema.trim());
  const linhas = texto.trim() ? linhasEstimadas(texto.trim()) : 0;
  const pronto = tema.trim().length >= 5 && texto.trim().length >= MIN_CARACTERES && linhas >= 7;

  const corrigir = async () => {
    setEnviando(true);
    try {
      const { redacao } = await apiPreparo.corrigirRedacao(tema.trim(), texto);
      setRedacoes((lista) => [redacao, ...(lista ?? [])]);
      setVendo(redacao);
      rolarPreparoAoTopo();
      setTexto("");
      setGuardado({ tema: temaSemana?.titulo ?? "", semana: inicio });
      aoCorrigir();
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui corrigir."), "erro");
    } finally {
      setEnviando(false);
    }
  };

  if (vendo) {
    return (
      <>
        <div className={css.saudacao}>
          <button type="button" className="y-btn y-btn--fantasma y-btn--sm" onClick={() => {
            setVendo(null);
            rolarPreparoAoTopo();
          }}>
            <ArrowLeft size={16} aria-hidden="true" /> Redações
          </button>
        </div>
        <section className={css.resultado}>
          <Anel pct={(vendo.total / 1000) * 100} valor={String(vendo.total)} legenda="de 1000" />
          <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
            <strong style={{ fontSize: 16 }}>{vendo.tema}</strong>
            {vendo.resumo ? <span className={css.ajuda}>{vendo.resumo}</span> : null}
            <span className={css.ajuda}><Info size={13} aria-hidden="true" style={{ display: "inline-block", verticalAlign: -2 }} /> Nota estimada pela IA, não é a correção oficial do Inep.</span>
          </div>
        </section>
        <section className={css.cartao}>
          {vendo.competencias.map((competencia, i) => (
            <div key={i} className={css.competencia}>
              <div className={css.competenciaTopo}>
                <span>C{i + 1} · {COMPETENCIAS[i]}</span>
                <strong>{competencia.nota}</strong>
              </div>
              <Barra pct={(competencia.nota / 200) * 100} cor={competencia.nota >= 160 ? "var(--verde)" : competencia.nota >= 120 ? "var(--roxo)" : "var(--rosa)"} />
              <p>{competencia.comentario}</p>
            </div>
          ))}
        </section>
        <details className={css.cartao}>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>Ver o texto enviado</summary>
          <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.7, color: "var(--t2)", marginBottom: 0 }}>{vendo.texto}</p>
        </details>
      </>
    );
  }

  return (
    <>
      <div className={css.saudacao}>
        <div>
          <h1>Redação</h1>
          <p>Escreva no modelo do ENEM e receba a nota das 5 competências, com o que fazer para subir.</p>
        </div>
      </div>
      <div className={css.calendarioCorpo}>
        <section className={css.cartao} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {semanal ? (
            <div className={`${css.tema} y-entra`}>
              <span className={css.exameTipo}>Tema da semana</span>
              <span className={css.ajuda} style={{ display: "flex", alignItems: "center", gap: 5, margin: "2px 0 6px" }}>
                <CalendarClock size={12} aria-hidden="true" style={{ flex: "none" }} />
                {temaSemana
                  ? `O mesmo para todo mundo · novo tema todo sábado · ${rotuloDaTroca(semanal.semana.dias)}`
                  : "O tema desta semana está saindo. Enquanto isso, escreva sobre um tema seu."}
              </span>
              {temaSemana ? (
                <>
                  <strong>{temaSemana.titulo}</strong>
                  {temaSemana.textos.map((textoMotivador, i) => <p key={i}>{textoMotivador}</p>)}
                  {tema !== temaSemana.titulo ? (
                    <button type="button" className={css.cartaoAcao} style={{ marginTop: 8, padding: 0 }} onClick={() => escolherTema(temaSemana.titulo)}>Usar este tema</button>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : null}
          <label>
            <span className="y-rotulo">Tema</span>
            <input className="y-campo" value={tema} maxLength={200} placeholder="Escreva o tema da redação" onChange={(evento) => escolherTema(evento.currentTarget.value)} />
          </label>
          {rascunhoAntigo ? (
            <p className={css.ajuda} role="status">
              Seu rascunho é do tema {semanaSeguinte(guardado.semana) === inicio ? "da semana passada" : "de uma semana anterior"}. Dá para terminar e corrigir normalmente.
            </p>
          ) : null}
          {rascunhoSemTema ? (
            <p className={css.ajuda} role="status">
              Este rascunho está sem tema. Escreva o tema em que ele foi escrito{temaSemana ? " ou use o tema da semana" : ""}.
            </p>
          ) : null}
          <label>
            <span className="y-rotulo">Seu texto</span>
            <textarea
              className={css.redacaoCampo}
              value={texto}
              maxLength={6000}
              placeholder="Introdução com tese, dois parágrafos de desenvolvimento e conclusão com proposta de intervenção (agente, ação, meio, efeito e detalhamento)."
              onChange={(evento) => setTexto(evento.currentTarget.value)}
            />
          </label>
          <div className={css.contadorLinhas} data-pouco={linhas < 7 || linhas > 30}>
            <span>≈ <strong>{linhas}</strong> de 30 linhas {linhas < 7 ? "(mínimo 7)" : linhas > 30 ? "(passou do limite da folha)" : ""}</span>
            <span>{texto.length} caracteres</span>
          </div>
          <button type="button" className="y-btn y-btn--primario" disabled={!pronto || enviando} data-carregando={enviando} onClick={() => void corrigir()}>
            <PenLine size={16} aria-hidden="true" /> Corrigir minha redação
          </button>
          <p className={css.ajuda}>A correção gasta 1 pergunta do dia. O rascunho fica guardado neste navegador.</p>
        </section>
        <section className={css.cartao}>
          <h2 className={css.cartaoTitulo} style={{ marginBottom: 12 }}>Suas redações</h2>
          {!redacoes && erro ? (
            <ErroCarregando texto={erro} tentar={() => {
              setErro("");
              setVersao((valor) => valor + 1);
            }} />
          ) : !redacoes ? <Carregando /> : null}
          {redacoes && !redacoes.length ? <p className={css.ajuda}>A primeira correção aparece aqui, com a evolução da nota.</p> : null}
          {redacoes?.length ? (
            <div className={css.historico}>
              {redacoes.slice(0, 12).map((redacao) => (
                <button key={redacao.id} type="button" className={css.historicoItem} onClick={() => {
                  setVendo(redacao);
                  rolarPreparoAoTopo();
                }}>
                  <span>
                    {redacao.semana ? (
                      <span className="y-badge" data-cor="roxo" style={{ height: 18, padding: "0 7px", marginRight: 6, fontSize: 11 }}>tema da semana · {diaMes(redacao.semana)}</span>
                    ) : null}
                    {quando.format(new Date(redacao.em))} · {redacao.tema}
                  </span>
                  <strong>{redacao.total}</strong>
                </button>
              ))}
            </div>
          ) : null}
        </section>
      </div>
    </>
  );
}
