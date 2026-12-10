"use client";

import { ArrowLeft, Clock, MessageSquare, RotateCcw, Send, Sparkles, Trophy } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { mensagemDe } from "@/lib/cliente/api";
import { apiPreparo, type ProvaDoDia, type SimuladoHoje } from "@/lib/cliente/preparo";
import { TextoInline, TextoRico } from "../../componentes/texto-rico";
import { Anel, Barra, Carregando, ErroCarregando, corDaMateria, nomeDaMateria, rolarPreparoAoTopo } from "./comum";
import css from "./preparo.module.css";

type Props = {
  explicarNoChat: (texto: string, materia: string, origem?: string) => void;
  avisar: (texto: string, tipo: "ok" | "erro") => void;
  aoEntregar: () => void;
};

const MINUTOS_POR_QUESTAO = 2.5;

function chaveRascunho(id: string) {
  return `yoka-simulado-${id}`;
}

type Rascunho = { respostas: Record<string, string>; segundos: number };

function lerRascunho(id: string): Rascunho {
  try {
    const bruto = JSON.parse(localStorage.getItem(chaveRascunho(id)) ?? "{}") as Record<string, unknown>;
    const novo = typeof bruto.respostas === "object" && bruto.respostas !== null;
    const letras = (novo ? bruto.respostas : bruto) as Record<string, unknown>;
    return {
      respostas: Object.fromEntries(Object.entries(letras).filter(([, valor]) => typeof valor === "string" && /^[A-E]$/.test(valor))) as Record<string, string>,
      segundos: novo ? Math.max(0, Math.floor(Number(bruto.segundos)) || 0) : 0,
    };
  } catch {
    return { respostas: {}, segundos: 0 };
  }
}

function relogio(segundos: number): string {
  const m = Math.floor(segundos / 60);
  const s = segundos % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function Simulado({ explicarNoChat, avisar, aoEntregar }: Props) {
  const [dados, setDados] = useState<SimuladoHoje | null>(null);
  const [erro, setErro] = useState("");
  const [aberta, setAberta] = useState<number | null>(null);

  const carregar = useCallback(async () => {
    try {
      setDados(await apiPreparo.simuladoHoje());
      setErro("");
    } catch (falha) {
      setErro(mensagemDe(falha, "Não consegui abrir o simulado."));
    }
  }, []);

  useEffect(() => {
    let vivo = true;
    apiPreparo.simuladoHoje()
      .then((resposta) => vivo && setDados(resposta))
      .catch((falha) => vivo && setErro(mensagemDe(falha, "Não consegui abrir o simulado.")));
    return () => {
      vivo = false;
    };
  }, []);

  const gerando = dados?.provas.some((prova) => prova.status === "gerando") ?? false;
  const falhou = dados?.provas.some((prova) => prova.status === "falhou") ?? false;
  const intervalo = gerando ? 5000 : falhou ? 60_000 : 0;
  useEffect(() => {
    if (!intervalo) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void carregar();
    }, intervalo);
    return () => window.clearInterval(timer);
  }, [intervalo, carregar]);

  const naLista = aberta === null;
  useEffect(() => {
    if (!naLista) return;
    const voltou = () => {
      if (document.visibilityState === "visible") void carregar();
    };
    document.addEventListener("visibilitychange", voltou);
    return () => document.removeEventListener("visibilitychange", voltou);
  }, [naLista, carregar]);

  const prova = dados?.provas.find((item) => item.tamanho === aberta) ?? null;
  if (prova && prova.status === "pronta" && prova.id) {
    return (
      <Folha
        key={prova.id}
        prova={prova}
        voltar={() => {
          setAberta(null);
          rolarPreparoAoTopo();
        }}
        explicarNoChat={explicarNoChat}
        avisar={avisar}
        entregue={(entrega) => {
          setDados((atual) => atual && { ...atual, provas: atual.provas.map((item) => (item.id === prova.id ? { ...item, entrega } : item)) });
          aoEntregar();
        }}
      />
    );
  }

  return (
    <>
      <div className={css.saudacao}>
        <div>
          <h1>Simulado do dia</h1>
          <p>Três provas novas por dia, as mesmas para todo mundo, no estilo dos vestibulares. Escolha o tamanho.</p>
        </div>
      </div>
      {erro ? (
        <ErroCarregando
          texto={erro}
          tentar={() => {
            setErro("");
            void carregar();
          }}
        />
      ) : !dados ? <Carregando /> : null}
      {dados ? (
        <div className={css.grade3}>
          {dados.provas.map((item) => (
            <CartaoProva key={item.tamanho} prova={item} abrir={() => {
              setAberta(item.tamanho);
              rolarPreparoAoTopo();
            }} />
          ))}
        </div>
      ) : null}
      {dados?.temas.length ? (
        <section className={css.cartao}>
          <h2 className={css.cartaoTitulo} style={{ marginBottom: 10 }}><Sparkles size={17} aria-hidden="true" /> Em alta entre os estudantes</h2>
          <div className={css.chips}>{dados.temas.map((tema) => <span key={tema} className={css.chip} style={{ cursor: "default" }}>{tema}</span>)}</div>
          <p className={css.ajuda} style={{ marginTop: 10 }}>Temas que mais apareceram nos estudos de quem autorizou, sem nomes. Eles guiam as questões de hoje.</p>
        </section>
      ) : null}
    </>
  );
}

function CartaoProva({ prova, abrir }: { prova: ProvaDoDia; abrir: () => void }) {
  const minutos = Math.round(prova.tamanho * MINUTOS_POR_QUESTAO);
  const entrega = prova.entrega;
  return (
    <section className={css.provaCartao} data-feita={Boolean(entrega)}>
      <span className={css.provaNumero}>{prova.tamanho}<small>questões</small></span>
      <div className={css.provaInfo}>
        <span><Clock size={14} aria-hidden="true" /> ~{minutos} min</span>
        <span>{prova.tamanho === 10 ? "Rápida" : prova.tamanho === 20 ? "Média" : "Completa"}</span>
      </div>
      {entrega ? (
        <div className={css.nota}>
          <strong>{entrega.acertos}/{entrega.total}</strong>
          <span className={css.ajuda}>{entrega.percentil !== null ? `melhor que ${entrega.percentil}% de quem fez` : "você foi um dos primeiros"}</span>
        </div>
      ) : null}
      {prova.status === "pronta" ? (
        <button type="button" className={`y-btn ${entrega ? "y-btn--suave" : "y-btn--primario"} y-btn--bloco`} onClick={abrir}>
          {entrega ? <><Trophy size={16} aria-hidden="true" /> Ver correção</> : "Começar"}
        </button>
      ) : prova.status === "gerando" ? (
        <button type="button" className="y-btn y-btn--fantasma y-btn--bloco" disabled>
          <span className="y-girador" aria-hidden="true" /> Montando as questões…
        </button>
      ) : (
        <p className={css.ajuda}>Esta prova ainda não ficou pronta. A Yoka tenta de novo em alguns minutos.</p>
      )}
    </section>
  );
}

function Folha({
  prova,
  voltar,
  explicarNoChat,
  avisar,
  entregue,
}: {
  prova: ProvaDoDia;
  voltar: () => void;
  explicarNoChat: (texto: string, materia: string, origem?: string) => void;
  avisar: (texto: string, tipo: "ok" | "erro") => void;
  entregue: (entrega: NonNullable<ProvaDoDia["entrega"]>) => void;
}) {
  const id = prova.id!;
  const entrega = prova.entrega;
  const [guardado] = useState(() => (entrega ? null : lerRascunho(id)));
  const [respostas, setRespostas] = useState<Record<string, string>>(() =>
    entrega ? Object.fromEntries(entrega.respostas.map((resposta) => [resposta.id, resposta.key ?? ""])) : guardado?.respostas ?? {},
  );
  const [segundos, setSegundos] = useState(() => guardado?.segundos ?? 0);
  const [enviando, setEnviando] = useState(false);
  const [confirmar, setConfirmar] = useState<null | "entregar" | "limpar">(null);
  const topo = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (entrega) return;
    const timer = window.setInterval(() => setSegundos((valor) => valor + 1), 1000);
    return () => window.clearInterval(timer);
  }, [entrega]);

  useEffect(() => {
    if (entrega) return;
    try {
      localStorage.setItem(chaveRascunho(id), JSON.stringify({ respostas, segundos } satisfies Rascunho));
    } catch {
    }
  }, [respostas, segundos, id, entrega]);

  useEffect(() => {
    topo.current?.scrollIntoView({ block: "start" });
  }, [entrega]);

  const respondidas = prova.questoes.filter((questao) => respostas[questao.id]).length;
  const resultados = useMemo(() => new Map((entrega?.resultados ?? []).map((resultado) => [resultado.id, resultado])), [entrega]);

  const entregar = async () => {
    setEnviando(true);
    try {
      const { entrega: nova } = await apiPreparo.entregar(id, Object.entries(respostas).map(([questao, key]) => ({ id: questao, key })), segundos);
      try { localStorage.removeItem(chaveRascunho(id)); } catch { }
      entregue(nova);
      rolarPreparoAoTopo();
      avisar(`Você acertou ${nova.acertos} de ${nova.total}.`, "ok");
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui entregar. Suas respostas continuam aqui."), "erro");
    } finally {
      setEnviando(false);
      setConfirmar(null);
    }
  };

  const porMateria = useMemo(() => {
    if (!entrega) return [];
    const mapa = new Map<string, { acertos: number; total: number }>();
    for (const item of entrega.itens) {
      const atual = mapa.get(item.materia) ?? { acertos: 0, total: 0 };
      atual.total += 1;
      if (item.status === "certa") atual.acertos += 1;
      mapa.set(item.materia, atual);
    }
    return [...mapa.entries()].map(([materia, valor]) => ({ materia, ...valor, pct: Math.round((valor.acertos / valor.total) * 100) })).sort((a, b) => a.pct - b.pct);
  }, [entrega]);

  return (
    <>
      <div ref={topo} className={css.saudacao}>
        <button type="button" className="y-btn y-btn--fantasma y-btn--sm" onClick={voltar}>
          <ArrowLeft size={16} aria-hidden="true" /> Simulados
        </button>
      </div>

      {entrega ? (
        <section className={css.resultado} aria-label="Resultado">
          <Anel pct={(entrega.acertos / entrega.total) * 100} valor={`${entrega.acertos}/${entrega.total}`} legenda="acertos" />
          <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0, width: "100%" }}>
            <strong style={{ fontSize: 18 }}>
              {entrega.acertos / entrega.total >= 0.8 ? "Excelente!" : entrega.acertos / entrega.total >= 0.6 ? "Muito bem!" : entrega.acertos / entrega.total >= 0.4 ? "Bom caminho." : "Cada erro aqui é um ponto a menos na prova de verdade."}
            </strong>
            <span className={css.ajuda}>
              {entrega.percentil !== null
                ? `Melhor que ${entrega.percentil}% ${entrega.pessoas === 1 ? "da outra pessoa que fez" : `das ${entrega.pessoas} outras pessoas que fizeram`} esta prova.`
                : "Você está entre os primeiros a fazer esta prova hoje."}
              {entrega.segundos ? ` Tempo: ${relogio(entrega.segundos)}.` : ""}
              {entrega.acertos < entrega.total ? " As que você errou foram para o caderno de erros." : ""}
            </span>
            <div className={css.materias}>
              {porMateria.map((item) => (
                <div key={item.materia} className={css.materiaLinha}>
                  <span>{nomeDaMateria(item.materia)}</span>
                  <Barra pct={item.pct} cor={corDaMateria(item.materia)} />
                  <span>{item.acertos}/{item.total}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : (
        <div className={css.folhaTopo}>
          <div className={css.folhaProgresso}>
            <span>{respondidas} de {prova.questoes.length} respondidas</span>
            <Barra pct={(respondidas / prova.questoes.length) * 100} />
          </div>
          <span className={css.relogio} aria-label="Tempo de prova"><Clock size={14} aria-hidden="true" style={{ display: "inline-block", verticalAlign: -2 }} /> {relogio(segundos)}</span>
        </div>
      )}

      {prova.questoes.map((questao, indice) => {
        const resultado = resultados.get(questao.id);
        const marcada = respostas[questao.id] ?? "";
        return (
          <article key={questao.id} id={`questao-${questao.id}`} className={css.questao} data-status={resultado?.status}>
            <div className={css.questaoTopo}>
              <strong>Questão {indice + 1}</strong>
              <span>{nomeDaMateria(questao.materia)} · {questao.tema} · estilo {questao.estilo}</span>
            </div>
            <TextoRico texto={questao.stem} className={css.enunciado} />
            <fieldset className={css.alternativas} disabled={Boolean(entrega)}>
              <legend className="sr-only">Alternativas da questão {indice + 1}</legend>
              {questao.choices.map((opcao) => {
                const certa = resultado ? opcao.key === resultado.answer : false;
                const errada = resultado ? opcao.key === marcada && !certa : false;
                return (
                  <label
                    key={opcao.key}
                    className={css.alternativa}
                    data-marcada={!resultado && marcada === opcao.key}
                    data-certa={certa}
                    data-errada={errada}
                    aria-disabled={Boolean(entrega)}
                  >
                    <input
                      type="radio"
                      name={questao.id}
                      value={opcao.key}
                      checked={marcada === opcao.key}
                      onChange={() => setRespostas((atual) => ({ ...atual, [questao.id]: opcao.key }))}
                    />
                    <span className={css.letra}>{opcao.key}</span>
                    <span><TextoInline texto={opcao.label} /></span>
                  </label>
                );
              })}
            </fieldset>
            {resultado ? (
              <>
                <div className={css.porque}>
                  <strong>{resultado.status === "certa" ? "Você acertou. " : resultado.status === "branco" ? `Em branco. Resposta: ${resultado.answer}. ` : `Resposta: ${resultado.answer}. `}</strong>
                  <TextoInline texto={resultado.explanation} />
                </div>
                {resultado.status !== "certa" ? (
                  <button
                    type="button"
                    className="y-btn y-btn--fantasma y-btn--sm"
                    style={{ alignSelf: "flex-start" }}
                    onClick={() => explicarNoChat(`Me explica esta questão de ${nomeDaMateria(questao.materia)} do simulado (tema: ${questao.tema}). Eu marquei ${marcada || "nada"} e a certa é ${resultado.answer}.\n\n${questao.stem}\n\n${questao.choices.map((opcao) => `${opcao.key}) ${opcao.label}`).join("\n")}`, questao.materia, questao.estilo)}
                  >
                    <MessageSquare size={15} aria-hidden="true" /> Explicar no chat
                  </button>
                ) : null}
              </>
            ) : null}
          </article>
        );
      })}

      {!entrega ? (
        <div className={css.rodapeFolha}>
          {confirmar === "entregar" ? (
            <>
              <span className={css.ajuda} style={{ marginRight: "auto", alignSelf: "center" }}>
                {prova.questoes.length - respondidas} em branco. Entregar assim?
              </span>
              <button type="button" className="y-btn y-btn--fantasma" onClick={() => setConfirmar(null)}>Continuar</button>
              <button type="button" className="y-btn y-btn--primario" disabled={enviando} data-carregando={enviando} onClick={() => void entregar()}>Entregar</button>
            </>
          ) : confirmar === "limpar" ? (
            <>
              <span className={css.ajuda} style={{ marginRight: "auto", alignSelf: "center" }}>
                Apagar {respondidas} {respondidas === 1 ? "resposta" : "respostas"}?
              </span>
              <button type="button" className="y-btn y-btn--fantasma" onClick={() => setConfirmar(null)}>Cancelar</button>
              <button
                type="button"
                className="y-btn y-btn--rosa"
                onClick={() => {
                  setRespostas({});
                  setConfirmar(null);
                }}
              >
                Apagar
              </button>
            </>
          ) : (
            <>
              <button type="button" className="y-btn y-btn--fantasma" onClick={() => setConfirmar("limpar")} disabled={!respondidas}>
                <RotateCcw size={15} aria-hidden="true" /> Limpar
              </button>
              <button
                type="button"
                className="y-btn y-btn--primario"
                disabled={enviando || !respondidas}
                data-carregando={enviando}
                onClick={() => (respondidas < prova.questoes.length ? setConfirmar("entregar") : void entregar())}
              >
                <Send size={15} aria-hidden="true" /> Entregar
              </button>
            </>
          )}
        </div>
      ) : null}
    </>
  );
}
