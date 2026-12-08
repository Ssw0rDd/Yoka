"use client";

import { CircleAlert, Code2, Maximize2, Play, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { prepararPlayground } from "@/lib/tutor/artefato";
import type { Playground as TipoPlayground } from "@/lib/tutor/types";
import { Modal } from "../ui/modal";
import { Segmento } from "../ui/segmento";
import css from "./estudio.module.css";

const MIN = 180;
const TETO_MAX = 900;

function tetoDaJanela() {
  if (typeof window === "undefined") return 640;
  return Math.max(320, Math.min(TETO_MAX, Math.round(window.innerHeight * 0.78)));
}

type Mensagem = { yoka?: unknown; h?: unknown; m?: unknown } | null;

const semInscricao = () => () => {};
const noCliente = () => true;
const noServidor = () => false;

function Quadro({
  srcDoc, sandbox, titulo, cheio = false, versao, aoErrar,
}: { srcDoc: string; sandbox: string; titulo: string; cheio?: boolean; versao: number; aoErrar: (mensagem: string) => void }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const montado = useSyncExternalStore(semInscricao, noCliente, noServidor);
  const [conteudo, setConteudo] = useState(320);
  const [teto, setTeto] = useState(tetoDaJanela);
  const [prontoEm, setProntoEm] = useState(-1);
  const pronto = prontoEm === versao;
  useEffect(() => {
    const medir = () => setTeto(tetoDaJanela());
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);
  useEffect(() => {
    const ouvir = (evento: MessageEvent) => {
      if (evento.source !== ref.current?.contentWindow) return;
      const dados = evento.data as Mensagem;
      if (!dados) return;
      if (dados.yoka === "erro") {
        aoErrar(typeof dados.m === "string" ? dados.m.slice(0, 160) : "");
        return;
      }
      if (dados.yoka !== "altura") return;
      setProntoEm(versao);
      if (cheio || typeof dados.h !== "number" || !Number.isFinite(dados.h)) return;
      setConteudo(Math.round(dados.h) + 4);
    };
    window.addEventListener("message", ouvir);
    return () => window.removeEventListener("message", ouvir);
  }, [cheio, aoErrar, versao]);
  const altura = Math.max(MIN, Math.min(teto, conteudo));
  return (
    <div className={css.quadroCaixa} data-pronto={pronto} style={cheio ? { height: "100%" } : { minHeight: altura }}>
      {montado ? (
        <iframe
          key={versao}
          ref={ref}
          title={titulo}
          sandbox={sandbox}
          srcDoc={srcDoc}
          referrerPolicy="no-referrer"
          loading="lazy"
          className={css.quadro}
          style={cheio ? { height: "100%" } : { height: altura }}
          onLoad={() => setProntoEm(versao)}
        />
      ) : null}
      {pronto ? null : (
        <div className={css.quadroCarregando} aria-hidden="true">
          <span className={css.quadroEsboco}><i /><i /><i /></span>
          <span>Preparando o exemplo…</span>
        </div>
      )}
    </div>
  );
}

export function Playground({ playground }: { playground: TipoPlayground }) {
  const quadro = useMemo(() => prepararPlayground(playground), [playground]);
  const [vista, setVista] = useState<"ver" | "codigo">("ver");
  const [cheio, setCheio] = useState(false);
  const [versao, setVersao] = useState(0);
  const [erro, setErro] = useState<{ versao: number; texto: string } | null>(null);
  const aoErrar = useCallback((texto: string) => setErro((atual) => (atual && atual.versao === versao ? atual : { versao, texto })), [versao]);
  if (!quadro) return null;
  const recomecar = () => {
    setErro(null);
    setVersao((valor) => valor + 1);
  };
  const erroAgora = erro && erro.versao === versao ? erro : null;
  return (
    <section className={css.playground} aria-label={`Playground: ${quadro.title}`}>
      <header className={css.playgroundTopo}>
        <span className={css.playgroundSelo} aria-hidden="true">
          <Play size={13} />
        </span>
        <span className={css.playgroundRotulo}>
          <small>Experimente</small>
          <strong>{quadro.title}</strong>
        </span>
        <Segmento
          rotulo="Modo do playground"
          valor={vista}
          mudar={setVista}
          className={css.playgroundModo}
          opcoes={[
            { valor: "ver", rotulo: "Visualizar" },
            { valor: "codigo", rotulo: <><Code2 size={14} aria-hidden="true" /> Código</> },
          ]}
        />
        <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Recomeçar o exemplo" title="Recomeçar" onClick={recomecar}>
          <RotateCcw size={15} aria-hidden="true" key={versao} className={versao > 0 ? css.girarUmaVez : undefined} />
        </button>
        <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Abrir em tela cheia" title="Tela cheia" onClick={() => setCheio(true)}>
          <Maximize2 size={15} aria-hidden="true" />
        </button>
      </header>
      {erroAgora && vista === "ver" ? (
        <div className={css.playgroundErro} role="status">
          <CircleAlert size={16} aria-hidden="true" />
          <span>Este exemplo travou{erroAgora.texto ? `: ${erroAgora.texto}` : "."}</span>
          <button type="button" className="y-btn y-btn--fantasma y-btn--sm" onClick={recomecar}>Recomeçar</button>
          <button type="button" className="y-btn y-btn--fantasma y-btn--sm" onClick={() => setVista("codigo")}>Ver código</button>
        </div>
      ) : null}
      {vista === "ver" ? (
        <Quadro srcDoc={quadro.srcDoc} sandbox={quadro.sandbox} titulo={quadro.title} versao={versao} aoErrar={aoErrar} />
      ) : (
        <pre className={css.playgroundCodigo}><code>{playground.html}</code></pre>
      )}
      <Modal aberto={cheio} fechar={() => setCheio(false)} titulo={quadro.title} tamanho="cheio">
        <div className={css.playgroundCheio}>
          <Quadro srcDoc={quadro.srcDoc} sandbox={quadro.sandbox} titulo={quadro.title} cheio versao={versao} aoErrar={aoErrar} />
        </div>
      </Modal>
    </section>
  );
}
