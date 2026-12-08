"use client";

import { Check, MessageSquare, Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { mensagemDe } from "@/lib/cliente/api";
import { apiPreparo, type ErroPublico } from "@/lib/cliente/preparo";
import { TextoInline, TextoRico } from "../../componentes/texto-rico";
import { Segmento } from "../../ui/segmento";
import { Ponto, corDaMateria, nomeDaMateria } from "./comum";
import css from "./preparo.module.css";

type Props = {
  explicarNoChat: (texto: string, materia: string, origem?: string) => void;
  revisarNoChat: (materia: string, texto: string, origem?: string) => void;
  avisar: (texto: string, tipo: "ok" | "erro") => void;
  aoMudar: () => void;
};

type Tentativa = { marcada: string; certa: boolean; answer: string; why: string };

export function Erros({ explicarNoChat, revisarNoChat, avisar, aoMudar }: Props) {
  const [erros, setErros] = useState<ErroPublico[] | null>(null);
  const [filtro, setFiltro] = useState<"pendentes" | "dominadas">("pendentes");
  const [materia, setMateria] = useState<string | null>(null);
  const [tentativas, setTentativas] = useState<Record<string, Tentativa>>({});
  const [revisando, setRevisando] = useState(false);

  const revisar = async (ids: string[]) => {
    if (revisando || !ids.length) return;
    setRevisando(true);
    try {
      const pedido = await apiPreparo.revisarErros(ids);
      setErros((lista) => lista?.map((item) => (pedido.ids.includes(item.id) && item.estado === "pendente" ? { ...item, estado: "revisada" } : item)) ?? null);
      aoMudar();
      revisarNoChat(pedido.materia, pedido.texto, erros?.find((item) => pedido.ids.includes(item.id) && item.questao.materia === pedido.materia)?.questao.estilo);
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui montar a revisão."), "erro");
    } finally {
      setRevisando(false);
    }
  };

  useEffect(() => {
    let vivo = true;
    apiPreparo.erros()
      .then((resposta) => vivo && setErros(resposta.erros))
      .catch((falha) => vivo && avisar(mensagemDe(falha, "Não consegui abrir o caderno de erros."), "erro"));
    return () => {
      vivo = false;
    };
  }, [avisar]);

  const refazer = async (erro: ErroPublico, letra: string) => {
    try {
      const resposta = await apiPreparo.refazerErro(erro.id, letra);
      setTentativas((atual) => ({ ...atual, [erro.id]: { marcada: letra, certa: resposta.certa, answer: resposta.answer, why: resposta.why } }));
      setErros((lista) => lista?.map((item) => (item.id === erro.id ? { ...item, estado: resposta.estado } : item)) ?? null);
      aoMudar();
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui conferir."), "erro");
    }
  };

  const daAba = (erros ?? []).filter((erro) => (filtro === "pendentes" ? erro.estado !== "dominada" || tentativas[erro.id] : erro.estado === "dominada"));
  const lista = materia ? daAba.filter((erro) => erro.questao.materia === materia) : daAba;
  const pendentes = (erros ?? []).filter((erro) => erro.estado !== "dominada").length;
  const porMateria = [...daAba.reduce((mapa, erro) => mapa.set(erro.questao.materia, (mapa.get(erro.questao.materia) ?? 0) + 1), new Map<string, number>())]
    .sort((a, b) => b[1] - a[1]);
  const lote = lista.filter((erro) => erro.estado !== "dominada").slice(0, 3);

  return (
    <>
      <div className={css.saudacao}>
        <div>
          <h1>Caderno de erros</h1>
          <p>As questões que você errou nos simulados e nas suas provas. Refaça sem olhar a resposta (acertou, ela sai da lista) ou mande para a Yoka revisar com você no chat da matéria.</p>
        </div>
        <Segmento
          rotulo="Filtro"
          valor={filtro}
          mudar={(valor) => {
            setFiltro(valor);
            setTentativas({});
          }}
          opcoes={[{ valor: "pendentes", rotulo: `Para refazer (${pendentes})` }, { valor: "dominadas", rotulo: "Dominadas" }]}
        />
      </div>
      {porMateria.length > 1 || (filtro === "pendentes" && lote.length) ? (
        <div className={css.errosBarra}>
          {porMateria.length > 1 ? (
            <div className={css.chips} role="group" aria-label="Matéria">
              <button type="button" className={css.chip} aria-pressed={materia === null} onClick={() => setMateria(null)}>Todas</button>
              {porMateria.map(([id, quantos]) => (
                <button key={id} type="button" className={css.chip} aria-pressed={materia === id} onClick={() => setMateria(id)}>
                  <Ponto cor={corDaMateria(id)} /> {nomeDaMateria(id)} <small className={css.chipConta}>{quantos}</small>
                </button>
              ))}
            </div>
          ) : <span />}
          {filtro === "pendentes" && lote.length ? (
            <button type="button" className="y-btn y-btn--primario y-btn--sm" disabled={revisando} data-carregando={revisando} onClick={() => void revisar(lote.map((erro) => erro.id))}>
              <Sparkles size={15} aria-hidden="true" />
              {lote.length === 1 ? "Revisar com a Yoka" : `Revisar ${lote.length} com a Yoka`}
            </button>
          ) : null}
        </div>
      ) : null}
      {!erros ? <p className={css.vazio}><span className="y-girador" /></p> : null}
      {erros && !lista.length ? (
        <p className={css.vazio}>{filtro === "pendentes" ? "Nada para refazer. Faça um simulado e os erros aparecem aqui." : "Nenhuma questão dominada ainda."}</p>
      ) : null}
      {lista.map((erro) => {
        const tentativa = tentativas[erro.id];
        const questao = erro.questao;
        return (
          <article key={erro.id} className={`${css.questao} ${css.erroCartao}`} data-status={tentativa ? (tentativa.certa ? "certa" : "errada") : undefined}>
            <div className={css.questaoTopo}>
              <strong>{nomeDaMateria(questao.materia)} · {questao.tema}</strong>
              <span>
                {erro.estado === "revisada" ? "Revisada com a Yoka · " : ""}Você marcou {erro.marcada || "nada"}
                {!tentativa ? (
                  <button type="button" className={css.cartaoAcao} disabled={revisando} onClick={() => void revisar([erro.id])} style={{ marginLeft: 10 }}>
                    <Sparkles size={13} aria-hidden="true" style={{ verticalAlign: -2 }} /> Revisar com a Yoka
                  </button>
                ) : null}
              </span>
            </div>
            <TextoRico texto={questao.stem} className={css.enunciado} />
            <div className={css.alternativas} role="group" aria-label="Alternativas">
              {questao.choices.map((opcao) => (
                <button
                  key={opcao.key}
                  type="button"
                  className={css.alternativa}
                  style={{ textAlign: "left", font: "inherit", color: "inherit" }}
                  data-certa={tentativa ? opcao.key === tentativa.answer : false}
                  data-errada={tentativa ? opcao.key === tentativa.marcada && !tentativa.certa : false}
                  disabled={Boolean(tentativa)}
                  aria-disabled={Boolean(tentativa)}
                  onClick={() => void refazer(erro, opcao.key)}
                >
                  <span className={css.letra}>{opcao.key}</span>
                  <span><TextoInline texto={opcao.label} /></span>
                </button>
              ))}
            </div>
            {tentativa ? (
              <>
                <div className={css.porque}>
                  <strong>{tentativa.certa ? <><Check size={15} aria-hidden="true" style={{ verticalAlign: -2 }} /> Agora foi! </> : <><X size={15} aria-hidden="true" style={{ verticalAlign: -2 }} /> Ainda não. Resposta: {tentativa.answer}. </>}</strong>
                  <TextoInline texto={tentativa.why} />
                </div>
                {!tentativa.certa ? (
                  <button
                    type="button"
                    className="y-btn y-btn--fantasma y-btn--sm"
                    style={{ alignSelf: "flex-start" }}
                    onClick={() => explicarNoChat(`Errei esta questão de ${nomeDaMateria(questao.materia)} duas vezes (tema: ${questao.tema}). Me explica do zero, devagar.\n\n${questao.stem}\n\n${questao.choices.map((opcao) => `${opcao.key}) ${opcao.label}`).join("\n")}\n\nResposta certa: ${tentativa.answer}.`, questao.materia, questao.estilo)}
                  >
                    <MessageSquare size={15} aria-hidden="true" /> Explicar no chat
                  </button>
                ) : null}
              </>
            ) : null}
          </article>
        );
      })}
    </>
  );
}
