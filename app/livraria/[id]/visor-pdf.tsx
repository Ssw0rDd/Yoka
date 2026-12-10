"use client";

import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from "pdfjs-dist/legacy/build/pdf.mjs";
import { AreaDesenho, type Ferramenta } from "@/app/componentes/desenho";
import { prefereMenosMovimento } from "@/app/ui/movimento";
import type { Traco } from "@/lib/desenho/tracos";
import type { Rabiscos } from "./rabiscos";
import css from "../livraria.module.css";

export type AlvoPagina = { pagina: number; n: number };

export type DesenhoNoPdf = {
  ativo: boolean;
  ferramenta: Ferramenta;
  cor: string;
  rabiscos: Rabiscos;
  mudarPagina: (pagina: number, fazer: (anterior: Traco[]) => Traco[]) => void;
};

type Props = {
  url: string;
  zoom: number;
  alvo: AlvoPagina | null;
  aoCarregar: (paginas: number) => void;
  aoMudarPagina: (pagina: number) => void;
  desenho: DesenhoNoPdf;
};

const TETO_PIXELS = 12_000_000;
const MARGEM = "150% 0px";

type Carga = { fase: "baixando"; pct: number | null } | { fase: "pronto"; doc: PDFDocumentProxy } | { fase: "erro"; texto: string };

class ErroLivraria extends Error {}

async function baixar(url: string, aoAvancar: (pct: number | null) => void, sinal: AbortSignal): Promise<Uint8Array> {
  const resposta = await fetch(url, { signal: sinal, cache: "default" });
  if (resposta.status === 404) throw new ErroLivraria("Esta prova não está mais na Livraria.");
  if (!resposta.ok || !resposta.body) throw new ErroLivraria("Não consegui baixar o PDF.");
  const total = Number(resposta.headers.get("content-length") ?? "0");
  const leitor = resposta.body.getReader();
  const partes: Uint8Array[] = [];
  let recebidos = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    partes.push(value);
    recebidos += value.length;
    aoAvancar(total ? Math.min(100, Math.round((recebidos / total) * 100)) : null);
  }
  const bytes = new Uint8Array(recebidos);
  let posicao = 0;
  for (const parte of partes) {
    bytes.set(parte, posicao);
    posicao += parte.length;
  }
  return bytes;
}

async function abrirPdf(bytes: Uint8Array): Promise<PDFDocumentLoadingTask> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) pdfjs.GlobalWorkerOptions.workerSrc = `/livraria/pdf.worker.mjs?v=${pdfjs.version}`;
  const apoio = (pasta: string) => new URL(`/livraria/pdfjs/${pdfjs.version}/${pasta}/`, window.location.origin).href;
  return pdfjs.getDocument({
    data: bytes,
    verbosity: 0,
    wasmUrl: apoio("wasm"),
    standardFontDataUrl: apoio("standard_fonts"),
    cMapUrl: apoio("cmaps"),
    cMapPacked: true,
    iccUrl: apoio("iccs"),
  });
}

export function VisorPdf({ url, zoom, alvo, aoCarregar, aoMudarPagina, desenho }: Props) {
  const [carga, setCarga] = useState<Carga>({ fase: "baixando", pct: null });
  const [tentativa, setTentativa] = useState(0);
  const [proporcoes, setProporcoes] = useState<number[]>([]);
  const [largura, setLargura] = useState(0);
  const [pertos, setPertos] = useState<Set<number>>(() => new Set());
  const [destacada, setDestacada] = useState<number | null>(null);
  const visor = useRef<HTMLDivElement>(null);
  const paginas = useRef(new Map<number, HTMLDivElement>());
  const avisos = useRef({ aoCarregar, aoMudarPagina });
  useEffect(() => {
    avisos.current = { aoCarregar, aoMudarPagina };
  }, [aoCarregar, aoMudarPagina]);

  useEffect(() => {
    const controle = new AbortController();
    let tarefa: PDFDocumentLoadingTask | null = null;
    (async () => {
      try {
        const aoAvancar = (pct: number | null) => setCarga((atual) => (atual.fase === "baixando" && atual.pct === pct ? atual : { fase: "baixando", pct }));
        const bytes = await baixar(url, aoAvancar, controle.signal);
        if (controle.signal.aborted) return;
        tarefa = await abrirPdf(bytes);
        const doc = await tarefa.promise;
        if (controle.signal.aborted) return;
        const medidas = await Promise.all(
          Array.from({ length: doc.numPages }, (_, i) => doc.getPage(i + 1).then((pagina) => {
            const base = pagina.getViewport({ scale: 1 });
            return base.height / base.width;
          })),
        );
        if (controle.signal.aborted) return;
        setProporcoes(medidas);
        setCarga({ fase: "pronto", doc });
        avisos.current.aoCarregar(doc.numPages);
      } catch (erro) {
        if (controle.signal.aborted) return;
        setCarga({ fase: "erro", texto: erro instanceof ErroLivraria ? erro.message : "Não consegui abrir este PDF." });
      }
    })();
    return () => {
      controle.abort();
      void tarefa?.destroy();
    };
  }, [url, tentativa]);

  useLayoutEffect(() => {
    const caixa = visor.current;
    if (!caixa) return;
    const medir = () => setLargura(Math.max(200, Math.min(caixa.clientWidth - (caixa.clientWidth < 700 ? 16 : 32), 1100)));
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(caixa);
    return () => observador.disconnect();
  }, []);

  const pronto = carga.fase === "pronto";
  useEffect(() => {
    const caixa = visor.current;
    if (!pronto || !caixa) return;
    const observador = new IntersectionObserver((entradas) => {
      setPertos((atual) => {
        const novo = new Set(atual);
        for (const entrada of entradas) {
          const numero = Number((entrada.target as HTMLElement).dataset.pagina);
          if (entrada.isIntersecting) novo.add(numero);
          else novo.delete(numero);
        }
        return novo;
      });
    }, { root: caixa, rootMargin: MARGEM });
    for (const elemento of paginas.current.values()) observador.observe(elemento);
    return () => observador.disconnect();
  }, [pronto, proporcoes.length]);

  const posicao = useRef({ y: 0, x: 0.5 });
  const medirAtual = useCallback(() => {
    const caixa = visor.current;
    if (!caixa) return;
    posicao.current = { y: caixa.scrollTop / Math.max(1, caixa.scrollHeight), x: (caixa.scrollLeft + caixa.clientWidth / 2) / Math.max(1, caixa.scrollWidth) };
    const linha = caixa.scrollTop + caixa.clientHeight * 0.33;
    let atual = 1;
    for (const [numero, elemento] of paginas.current) {
      if (elemento.offsetTop <= linha && numero > atual) atual = numero;
    }
    avisos.current.aoMudarPagina(atual);
  }, []);
  useEffect(() => {
    const caixa = visor.current;
    if (!caixa || !pronto) return;
    let quadro = 0;
    const aoRolar = () => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(medirAtual);
    };
    caixa.addEventListener("scroll", aoRolar, { passive: true });
    return () => {
      cancelAnimationFrame(quadro);
      caixa.removeEventListener("scroll", aoRolar);
    };
  }, [pronto, medirAtual]);

  useLayoutEffect(() => {
    const caixa = visor.current;
    if (!caixa) return;
    const guardada = posicao.current;
    caixa.scrollTop = guardada.y * caixa.scrollHeight;
    caixa.scrollLeft = guardada.x * caixa.scrollWidth - caixa.clientWidth / 2;
  }, [zoom]);

  useEffect(() => {
    if (!pronto || !alvo || !proporcoes.length) return;
    const elemento = paginas.current.get(Math.max(1, Math.min(proporcoes.length, alvo.pagina)));
    const caixa = visor.current;
    if (!elemento || !caixa) return;
    caixa.scrollTo({ top: elemento.offsetTop - 8, behavior: alvo.n === 0 || prefereMenosMovimento() ? "auto" : "smooth" });
    setDestacada(alvo.pagina);
    const tempo = window.setTimeout(() => setDestacada(null), 1400);
    return () => window.clearTimeout(tempo);
  }, [alvo, pronto, proporcoes.length]);

  const larguraPagina = Math.round(largura * zoom);
  return (
    <div className={css.visor} ref={visor} aria-label="Prova em PDF">
      <p className="sr-only" role="status">
        {carga.fase === "baixando" ? "Abrindo a prova…" : carga.fase === "pronto" ? `Prova aberta, ${carga.doc.numPages} páginas.` : ""}
      </p>
      {carga.fase === "baixando" ? (
        <div className={css.estado}>
          <span className="y-girador" />
          <p>Abrindo a prova{carga.pct !== null ? ` (${carga.pct}%)` : ""}…</p>
          {carga.pct !== null ? <span className={css.progresso}><span style={{ "--p": carga.pct } as CSSProperties} /></span> : null}
        </div>
      ) : null}
      {carga.fase === "erro" ? (
        <div className={css.estado} role="alert">
          <p>{carga.texto}</p>
          <button
            type="button"
            className="y-btn y-btn--primario y-btn--sm"
            onClick={() => {
              setCarga({ fase: "baixando", pct: null });
              setTentativa((n) => n + 1);
            }}
          >
            <RotateCcw size={15} aria-hidden="true" /> Tentar de novo
          </button>
        </div>
      ) : null}
      {carga.fase === "pronto" ? (
        <div className={css.coluna} style={{ width: Math.max(larguraPagina + (largura < 700 ? 16 : 32), 0) }}>
          {proporcoes.map((proporcao, i) => (
            <PaginaPdf
              key={i + 1}
              doc={carga.doc}
              numero={i + 1}
              largura={larguraPagina}
              altura={Math.round(larguraPagina * proporcao)}
              perto={pertos.has(i + 1)}
              destacada={destacada === i + 1}
              desenho={desenho}
              registrar={(elemento) => {
                if (elemento) paginas.current.set(i + 1, elemento);
                else paginas.current.delete(i + 1);
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

const SEM_TRACOS: Traco[] = [];

function PaginaPdf({ doc, numero, largura, altura, perto, destacada, desenho, registrar }: {
  doc: PDFDocumentProxy;
  numero: number;
  largura: number;
  altura: number;
  perto: boolean;
  destacada: boolean;
  desenho: DesenhoNoPdf;
  registrar: (elemento: HTMLDivElement | null) => void;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const [desenhada, setDesenhada] = useState(false);

  useEffect(() => {
    const alvo = caixa.current;
    if (!perto || !alvo || largura < 50) return;
    let tarefa: RenderTask | null = null;
    let vivo = true;
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    (async () => {
      try {
        const pagina = await doc.getPage(numero);
        if (!vivo) return;
        const base = pagina.getViewport({ scale: 1 });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        let escala = (largura * dpr) / base.width;
        const pixels = base.width * escala * base.height * escala;
        if (pixels > TETO_PIXELS) escala *= Math.sqrt(TETO_PIXELS / pixels);
        const viewport = pagina.getViewport({ scale: escala });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        tarefa = pagina.render({ canvas, viewport });
        await tarefa.promise;
        if (!vivo) return;
        for (const antigo of alvo.querySelectorAll("canvas")) {
          antigo.width = 0;
          antigo.height = 0;
        }
        alvo.querySelector("canvas")?.remove();
        alvo.prepend(canvas);
        setDesenhada(true);
      } catch {
      }
    })();
    return () => {
      vivo = false;
      tarefa?.cancel();
    };
  }, [doc, numero, largura, perto]);

  useEffect(() => {
    const alvo = caixa.current;
    if (perto || !alvo) return;
    for (const antigo of alvo.querySelectorAll("canvas")) {
      antigo.width = 0;
      antigo.height = 0;
      antigo.remove();
    }
    setDesenhada(false);
  }, [perto]);

  return (
    <div
      ref={(elemento) => {
        caixa.current = elemento;
        registrar(elemento);
      }}
      className={css.pagina}
      data-pagina={numero}
      data-alvo={destacada}
      data-desenhada={desenhada}
      data-rabiscando={desenho.ativo}
      style={{ width: largura, height: altura }}
      role="img"
      aria-label={`Página ${numero}`}
    >
      {perto ? (
        <div className={css.rabisco}>
          <AreaDesenho
            ativo={desenho.ativo}
            ferramenta={desenho.ferramenta}
            cor={desenho.cor}
            tracos={desenho.rabiscos[numero] ?? SEM_TRACOS}
            mudar={(fazer) => desenho.mudarPagina(numero, fazer)}
          >
            {null}
          </AreaDesenho>
        </div>
      ) : null}
      <span className={css.numeroPagina} aria-hidden="true">{numero}</span>
    </div>
  );
}
