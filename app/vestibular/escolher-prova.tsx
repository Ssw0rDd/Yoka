"use client";

import { ArrowLeft, Check, GraduationCap, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { apiPreparo, type DataProva } from "@/lib/cliente/preparo";
import { EXAMES, MATERIAS, temasDe, type Exame, type IdMateria } from "@/lib/vestibular/catalogo";
import { chaveDaCategoria, type CategoriaVestibular } from "@/lib/vestibular/categorias";
import { Modal } from "../ui/modal";
import { Contagem, Ponto, dataCurta } from "../estudo/preparo/comum";
import css from "../estudo/preparo/preparo.module.css";

const TIPO: Record<Exame["tipo"], string> = { enem: "Nacional", vestibular: "Vestibular", militar: "Militar", outro: "Livre" };
const BASICAS: IdMateria[] = ["portugues", "matematica", "historia", "geografia"];
const LIVRES = (Object.keys(MATERIAS) as IdMateria[]).filter((id) => id !== "redacao");

function semAcento(texto: string) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

type Props = {
  fechar: () => void;
  jaTem: string[];
  adicionar: (categoria: CategoriaVestibular) => Promise<void>;
};

export function EscolherProva({ fechar, jaTem, adicionar }: Props) {
  const [datas, setDatas] = useState<Record<string, DataProva>>({});
  const [busca, setBusca] = useState("");
  const [exameId, setExameId] = useState<string | null>(null);
  const [nomeLivre, setNomeLivre] = useState("");
  const [dataLivre, setDataLivre] = useState("");
  const [materiasLivres, setMateriasLivres] = useState<IdMateria[]>(BASICAS);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let vivo = true;
    void apiPreparo.datas().then((resposta) => vivo && setDatas(resposta.datas)).catch(() => {});
    return () => {
      vivo = false;
    };
  }, []);

  const exame = EXAMES.find((item) => item.id === exameId) ?? null;
  const lista = useMemo(() => {
    const termo = semAcento(busca.trim());
    return termo ? EXAMES.filter((item) => semAcento(`${item.sigla} ${item.nome} ${TIPO[item.tipo]}`).includes(termo)) : EXAMES;
  }, [busca]);

  const categoria: CategoriaVestibular | null = !exame
    ? null
    : exame.id === "outro"
      ? { exame: "outro", nomeLivre: nomeLivre.replace(/\s+/g, " ").trim(), ...(dataLivre ? { dataLivre } : {}), materias: materiasLivres }
      : { exame: exame.id };
  const repetida = categoria ? jaTem.includes(chaveDaCategoria(categoria)) : false;
  const pronto = Boolean(categoria && !repetida && (categoria.exame !== "outro" || (categoria.nomeLivre && materiasLivres.length)));

  const confirmar = async () => {
    if (!categoria || !pronto || enviando) return;
    setEnviando(true);
    try {
      await adicionar(categoria);
      fechar();
    } catch {
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal
      aberto
      fechar={fechar}
      tamanho="largo"
      icone={<GraduationCap size={18} aria-hidden="true" />}
      titulo={exame ? (exame.id === "outro" ? "Seu concurso" : exame.nome) : "Qual prova você pretende fazer?"}
      rodape={exame ? (
        <>
          <button type="button" className="y-btn y-btn--fantasma" onClick={() => setExameId(null)}>
            <ArrowLeft size={16} aria-hidden="true" /> Outra prova
          </button>
          <button type="button" className="y-btn y-btn--primario" disabled={!pronto || enviando} data-carregando={enviando} onClick={() => void confirmar()}>
            {repetida ? "Já está na sua lista" : `Estudar para ${exame.id === "outro" ? nomeLivre.trim() || "o concurso" : exame.sigla}`}
          </button>
        </>
      ) : undefined}
    >
      {!exame ? (
        <>
          <label className={`y-campo-icone ${css.busca}`} style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Search size={16} aria-hidden="true" style={{ color: "var(--t3)" }} />
            <span className="sr-only">Buscar prova</span>
            <input className="y-campo" type="search" placeholder="ENEM, Fuvest, ITA, EsPCEx…" value={busca} onChange={(evento) => setBusca(evento.currentTarget.value)} autoFocus />
          </label>
          <div className={css.exames}>
            {lista.map((item) => {
              const data = datas[item.id];
              const tem = item.id !== "outro" && jaTem.includes(item.id);
              return (
                <button key={item.id} type="button" className={css.exame} onClick={() => setExameId(item.id)} aria-label={tem ? `${item.sigla}, já está na sua lista` : undefined}>
                  <span className={css.exameTipo}>{tem ? <><Check size={11} aria-hidden="true" /> Na sua lista</> : TIPO[item.tipo]}</span>
                  <strong>{item.sigla}</strong>
                  <small>{item.nome}</small>
                  {data ? (
                    <>
                      <Contagem dias={data.dias} />
                      <small>{dataCurta(data.data)}{data.situacao === "prevista" ? " (prevista)" : ""}</small>
                    </>
                  ) : item.id === "outro" ? <small>Você escreve o nome, a data e as matérias.</small> : null}
                </button>
              );
            })}
            {lista.length === 0 ? <p className={css.vazio}>Nenhuma prova com “{busca}”. Escolha “Outro concurso”.</p> : null}
          </div>
        </>
      ) : exame.id === "outro" ? (
        <div className={css.passo}>
          <div className={css.formLinha}>
            <label>
              <span className="y-rotulo">Nome do concurso</span>
              <input className="y-campo" value={nomeLivre} maxLength={60} placeholder="Ex.: PM-SP, Banco do Brasil" autoFocus onChange={(evento) => setNomeLivre(evento.currentTarget.value)} />
            </label>
            <label>
              <span className="y-rotulo">Data da prova (se souber)</span>
              <input className="y-campo" type="date" value={dataLivre} onChange={(evento) => setDataLivre(evento.currentTarget.value)} />
            </label>
          </div>
          <div>
            <span className="y-rotulo">Matérias que ele cobra</span>
            <div className={css.chips} role="group" aria-label="Matérias">
              {LIVRES.map((id) => (
                <button
                  key={id}
                  type="button"
                  className={css.chip}
                  aria-pressed={materiasLivres.includes(id)}
                  onClick={() => setMateriasLivres((atual) => (atual.includes(id) ? atual.filter((item) => item !== id) : [...atual, id]))}
                >
                  <Ponto cor={MATERIAS[id].cor} /> {MATERIAS[id].nome}
                </button>
              ))}
            </div>
          </div>
          {repetida ? <p className={css.ajuda}>Esse concurso já está na sua lista.</p> : null}
        </div>
      ) : (
        <div className={css.passo}>
          <p className={css.ajuda}>
            {datas[exame.id] ? <><Contagem dias={datas[exame.id]!.dias} /> · </> : null}
            {exame.formato.questoes ? `${exame.formato.questoes} questões, ${exame.formato.alternativas} alternativas · ` : ""}
            {exame.estilo.split(". ")[0]}.
          </p>
          <div>
            <span className="y-rotulo">Cada matéria vira uma pasta com as suas conversas</span>
            <div className={css.chips}>
              {exame.materias.filter((id) => id !== "redacao").map((id) => (
                <span key={id} className={css.chip} title={temasDe(exame, id).filter((tema) => tema.incidencia === "alta").slice(0, 4).map((tema) => tema.nome).join(" · ")}>
                  <Ponto cor={MATERIAS[id].cor} /> {MATERIAS[id].nome}
                </span>
              ))}
            </div>
          </div>
          {exame.materias.includes("redacao") ? <p className={css.ajuda}>Tem redação: peça em qualquer conversa desta prova ou use a seção Redação.</p> : null}
          {repetida ? <p className={css.ajuda}>Essa prova já está na sua lista. Escolha uma matéria na lateral para estudar.</p> : null}
        </div>
      )}
    </Modal>
  );
}
