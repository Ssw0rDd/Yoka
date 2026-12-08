"use client";

import { ArrowLeft, Info, PenLine } from "lucide-react";
import { useEffect, useState } from "react";
import { mensagemDe } from "@/lib/cliente/api";
import { apiPreparo } from "@/lib/cliente/preparo";
import type { Redacao as DadosRedacao, TemaRedacao } from "@/lib/diario/preparo";
import { linhasEstimadas, MIN_CARACTERES } from "@/lib/redacao/corrigir";
import { Anel, Barra, rolarPreparoAoTopo } from "./comum";
import css from "./preparo.module.css";

const COMPETENCIAS = [
  "Norma culta",
  "Tema e repertório",
  "Argumentação",
  "Coesão",
  "Proposta de intervenção",
];
const quando = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" });

type Props = { avisar: (texto: string, tipo: "ok" | "erro") => void; aoCorrigir: () => void };

export function Redacao({ avisar, aoCorrigir }: Props) {
  const [temaDoDia, setTemaDoDia] = useState<TemaRedacao | null>(null);
  const [redacoes, setRedacoes] = useState<DadosRedacao[] | null>(null);
  const [tema, setTema] = useState("");
  const [texto, setTexto] = useState(() => {
    try { return localStorage.getItem("yoka-redacao") ?? ""; } catch { return ""; }
  });
  const [enviando, setEnviando] = useState(false);
  const [vendo, setVendo] = useState<DadosRedacao | null>(null);

  useEffect(() => {
    let vivo = true;
    apiPreparo.redacoes()
      .then((dados) => {
        if (!vivo) return;
        setTemaDoDia(dados.temaDoDia);
        setRedacoes(dados.redacoes);
        setTema((atual) => atual || dados.temaDoDia?.titulo || "");
      })
      .catch((falha) => vivo && avisar(mensagemDe(falha, "Não consegui abrir as redações."), "erro"));
    return () => {
      vivo = false;
    };
  }, [avisar]);

  useEffect(() => {
    try { localStorage.setItem("yoka-redacao", texto); } catch { }
  }, [texto]);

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
            <span className={css.ajuda}><Info size={13} aria-hidden="true" style={{ verticalAlign: -2 }} /> Nota estimada pela IA, não é a correção oficial do Inep.</span>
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
          {temaDoDia ? (
            <div className={css.tema}>
              <span className={css.exameTipo}>Tema do dia</span>
              <strong>{temaDoDia.titulo}</strong>
              {temaDoDia.textos.map((textoMotivador, i) => <p key={i}>{textoMotivador}</p>)}
              {tema !== temaDoDia.titulo ? (
                <button type="button" className={css.cartaoAcao} style={{ marginTop: 8, padding: 0 }} onClick={() => setTema(temaDoDia.titulo)}>Usar este tema</button>
              ) : null}
            </div>
          ) : null}
          <label>
            <span className="y-rotulo">Tema</span>
            <input className="y-campo" value={tema} maxLength={200} placeholder="Escreva o tema da redação" onChange={(evento) => setTema(evento.currentTarget.value)} />
          </label>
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
          {!redacoes ? <span className="y-girador" /> : null}
          {redacoes && !redacoes.length ? <p className={css.ajuda}>A primeira correção aparece aqui, com a evolução da nota.</p> : null}
          {redacoes?.length ? (
            <div className={css.historico}>
              {redacoes.slice(0, 12).map((redacao) => (
                <button key={redacao.id} type="button" className={css.historicoItem} onClick={() => {
                  setVendo(redacao);
                  rolarPreparoAoTopo();
                }}>
                  <span>{quando.format(new Date(redacao.em))} · {redacao.tema}</span>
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
