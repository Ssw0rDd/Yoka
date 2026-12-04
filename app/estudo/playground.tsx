"use client";

import { Code2, Maximize2, Play, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { prepararPlayground } from "@/lib/tutor/artefato";
import type { Playground as TipoPlayground } from "@/lib/tutor/types";
import { Modal } from "../ui/modal";
import { Segmento } from "../ui/segmento";
import css from "./estudio.module.css";

// Altura do quadro em px: o exemplo pede a dele por postMessage, mas fica entre estes limites.
const MIN = 180;
const MAX = 820;

// O quadro é código não confiável: sandbox só com scripts, origem opaca, CSP no srcDoc.
// A única mensagem aceita é a altura, do próprio quadro, presa entre limites.
function Quadro({ srcDoc, sandbox, titulo, cheio = false, versao }: { srcDoc: string; sandbox: string; titulo: string; cheio?: boolean; versao: number }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [altura, setAltura] = useState(320);
  // Até o quadro carregar, um esboço calmo ocupa o lugar; depois o exemplo entra com fade.
  const [prontoEm, setProntoEm] = useState(-1);
  const pronto = prontoEm === versao;
  useEffect(() => {
    if (cheio) return;
    const ouvir = (evento: MessageEvent) => {
      // Com origem opaca não dá para checar evento.origin; a fonte tem de ser a janela deste iframe.
      if (evento.source !== ref.current?.contentWindow) return;
      const dados = evento.data as { yoka?: unknown; h?: unknown } | null;
      if (!dados || dados.yoka !== "altura" || typeof dados.h !== "number" || !Number.isFinite(dados.h)) return;
      setAltura(Math.max(MIN, Math.min(MAX, Math.round(dados.h) + 4)));
    };
    window.addEventListener("message", ouvir);
    return () => window.removeEventListener("message", ouvir);
  }, [cheio]);
  return (
    <div className={css.quadroCaixa} data-pronto={pronto} style={cheio ? { height: "100%" } : undefined}>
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
      {pronto ? null : (
        <div className={css.quadroCarregando} aria-hidden="true">
          <span className={css.quadroEsboco}><i /><i /><i /></span>
          <span>Preparando o exemplo…</span>
        </div>
      )}
    </div>
  );
}

// Exemplo HTML interativo que o tutor manda junto da resposta.
export function Playground({ playground }: { playground: TipoPlayground }) {
  // null quando o HTML não passa na preparação; aí o bloco simplesmente não aparece.
  const quadro = useMemo(() => prepararPlayground(playground), [playground]);
  const [vista, setVista] = useState<"ver" | "codigo">("ver");
  const [cheio, setCheio] = useState(false);
  // Recomeçar sobe a versão, que vira key do iframe: o exemplo remonta do zero.
  const [versao, setVersao] = useState(0);
  if (!quadro) return null;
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
        <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Recomeçar o exemplo" title="Recomeçar" onClick={() => setVersao((valor) => valor + 1)}>
          <RotateCcw size={15} aria-hidden="true" key={versao} className={versao > 0 ? css.girarUmaVez : undefined} />
        </button>
        <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Abrir em tela cheia" title="Tela cheia" onClick={() => setCheio(true)}>
          <Maximize2 size={15} aria-hidden="true" />
        </button>
      </header>
      {vista === "ver" ? (
        <Quadro srcDoc={quadro.srcDoc} sandbox={quadro.sandbox} titulo={quadro.title} versao={versao} />
      ) : (
        <pre className={css.playgroundCodigo}><code>{playground.html}</code></pre>
      )}
      <Modal aberto={cheio} fechar={() => setCheio(false)} titulo={quadro.title} tamanho="cheio">
        <div className={css.playgroundCheio}>
          <Quadro srcDoc={quadro.srcDoc} sandbox={quadro.sandbox} titulo={quadro.title} cheio versao={versao} />
        </div>
      </Modal>
    </section>
  );
}
