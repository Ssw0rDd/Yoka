"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { FORMAS, formaValida, TRACO_FORMA } from "@/lib/voz/formas";
import { campoDaForma, desenharCampo, type CampoTexto } from "@/lib/voz/liquido-campo";
import {
  avancar,
  bolaNaTela,
  caixaDaForma,
  caixaDoTexto,
  criarLiquido,
  maoAperta,
  maoMove,
  maoSai,
  maoSolta,
  medirCena,
  noQuadro,
  SANGRA_PX,
  type Caixa,
  type Cena,
  type Pegou,
} from "@/lib/voz/liquido-fisica";
import { criarMotor } from "@/lib/voz/liquido-motor";
import { forcaDaVoz, OrbeVoz, type FaseVoz } from "./orbe-voz";
import css from "./voz.module.css";

type Props = {
  fase: FaseVoz;
  nivel: number;
  parado: boolean;
  mudo: boolean;
  destaque?: string;
  forma?: string;
  aoTocar?: () => void;
  rotuloToque?: string;
};

const ARRASTO_PX = 8;
const TOQUE_MS = 600;
const SANGRA = { "--sangra": `${SANGRA_PX}px` } as CSSProperties;

function caixaDoCampo(campo: CampoTexto | null, cena: Cena): Caixa | null {
  if (!campo) return null;
  return campo.tipo === "forma" ? caixaDaForma(campo, cena) : caixaDoTexto(campo, cena);
}

export function OrbeLiquida({ fase, nivel, parado, mudo, destaque = "", forma = "", aoTocar, rotuloToque = "" }: Props) {
  const cenaRef = useRef<HTMLDivElement>(null);
  const acao = useRef<HTMLButtonElement>(null);
  const texto = destaque.replace(/\s+/g, " ").trim();
  const idForma = formaValida(forma);
  const silhueta = idForma ? (FORMAS.get(idForma) ?? null) : null;
  const pedido = silhueta ? `forma:${silhueta.id}` : texto ? `texto:${texto}` : "";
  const alvo = useRef({ fase, nivel, mudo, pedido, texto, idForma });
  const tocar = useRef(aoTocar);
  const [semWebgl, setSemWebgl] = useState(false);

  useEffect(() => {
    alvo.current = { fase, nivel, mudo, pedido, texto, idForma };
    tocar.current = aoTocar;
  }, [fase, nivel, mudo, pedido, texto, idForma, aoTocar]);

  useEffect(() => {
    if (parado) return;
    const palco = cenaRef.current;
    const reduzido = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const canvas = !reduzido && palco ? document.createElement("canvas") : null;
    if (canvas && palco) {
      canvas.className = css.cenaCanvas;
      canvas.setAttribute("aria-hidden", "true");
      palco.prepend(canvas);
    }
    const motor = canvas ? criarMotor(canvas) : null;
    if (!motor || !canvas || !palco) {
      canvas?.remove();
      const quadro = window.requestAnimationFrame(() => setSemWebgl(true));
      return () => window.cancelAnimationFrame(quadro);
    }

    const liquido = criarLiquido();
    let cena = medirCena(1, 1, window.innerWidth, window.innerHeight);
    let telaL = 1;
    let telaA = 1;
    let campo: CampoTexto | null = null;
    let caixa: Caixa | null = null;
    let naTextura = "";
    let tentado = "";
    const medir = () => {
      cena = medirCena(palco.offsetWidth, palco.offsetHeight, window.innerWidth, window.innerHeight);
      telaL = canvas.offsetWidth || palco.offsetWidth + 2 * SANGRA_PX;
      telaA = canvas.offsetHeight || palco.offsetHeight + 2 * SANGRA_PX;
      caixa = caixaDoCampo(campo, cena);
    };
    medir();
    const observador = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(medir);
    observador?.observe(palco);
    window.addEventListener("resize", medir);

    const local = (evento: PointerEvent): [number, number] => {
      const caixaDom = palco.getBoundingClientRect();
      const sx = caixaDom.width ? palco.offsetWidth / caixaDom.width : 1;
      const sy = caixaDom.height ? palco.offsetHeight / caixaDom.height : 1;
      return [(evento.clientX - caixaDom.left) * sx, (evento.clientY - caixaDom.top) * sy];
    };
    let aperto: { x: number; y: number; t: number; pegou: Pegou; arrastou: boolean } | null = null;
    const aoMover = (evento: PointerEvent) => {
      const [x, y] = local(evento);
      maoMove(liquido, cena, caixa, x, y);
      if (aperto && Math.hypot(x - aperto.x, y - aperto.y) > ARRASTO_PX) aperto.arrastou = true;
    };
    const aoApertar = (evento: PointerEvent) => {
      if (evento.pointerType === "mouse" && evento.button !== 0) return;
      const [x, y] = local(evento);
      aperto = { x, y, t: performance.now(), pegou: maoAperta(liquido, cena, caixa, x, y), arrastou: false };
      try {
        palco.setPointerCapture(evento.pointerId);
      } catch {
      }
    };
    const aoSoltar = (evento: PointerEvent) => {
      const solto = aperto;
      aperto = null;
      maoSolta(liquido);
      if (evento.pointerType !== "mouse") maoSai(liquido);
      if (solto && !solto.arrastou && solto.pegou === "gota" && performance.now() - solto.t < TOQUE_MS) tocar.current?.();
    };
    const aoCancelar = () => {
      aperto = null;
      maoSolta(liquido);
      maoSai(liquido);
    };
    const aoSair = () => {
      if (!aperto) maoSai(liquido);
    };
    palco.addEventListener("pointermove", aoMover);
    palco.addEventListener("pointerdown", aoApertar);
    palco.addEventListener("pointerup", aoSoltar);
    palco.addEventListener("pointercancel", aoCancelar);
    palco.addEventListener("pointerleave", aoSair);

    let quadro = 0;
    let perdido = false;
    const paraCss = () => {
      perdido = true;
      window.cancelAnimationFrame(quadro);
      canvas.remove();
      acao.current?.removeAttribute("style");
      setSemWebgl(true);
    };
    const aoPerder = (evento: Event) => {
      evento.preventDefault();
      paraCss();
    };
    canvas.addEventListener("webglcontextlost", aoPerder);

    let anterior = performance.now();
    let maoAtual = "";
    let bolaAtual = "";
    const desenhar = (agora: number) => {
      if (perdido) return;
      quadro = window.requestAnimationFrame(desenhar);
      const dt = Math.min(0.05, Math.max(0, (agora - anterior) / 1000));
      anterior = agora;
      const { fase: f, nivel: n, mudo: m, pedido, texto: letras, idForma: desenho } = alvo.current;
      if (pedido !== naTextura && pedido !== tentado && liquido.forma.x < 0.06) {
        tentado = pedido;
        campo = desenho ? campoDaForma(desenho) : letras ? desenharCampo(letras) : null;
        if (desenho && !campo) {
          paraCss();
          return;
        }
        motor.trocarTexto(campo);
        naTextura = campo ? pedido : "";
        caixa = caixaDoCampo(campo, cena);
      }
      if (!pedido) tentado = "";
      avancar(liquido, { fase: f, forca: m ? 0 : forcaDaVoz(n), mudo: m, texto: Boolean(pedido) && pedido === naTextura }, dt, cena);
      motor.desenhar(noQuadro(liquido, cena, caixa), telaL, telaA);

      const mao = liquido.mao.pressionada && liquido.mao.pegou ? "puxando" : liquido.mao.sobre ? "sobre" : "";
      if (mao !== maoAtual) {
        maoAtual = mao;
        palco.dataset.mao = mao;
      }
      const botao = acao.current;
      if (botao) {
        const bola = bolaNaTela(liquido, cena, caixa);
        const chave = `${bola.x.toFixed(0)},${bola.y.toFixed(0)},${bola.r.toFixed(0)}`;
        if (chave !== bolaAtual) {
          bolaAtual = chave;
          botao.style.left = `${bola.x}px`;
          botao.style.top = `${bola.y}px`;
          botao.style.width = `${bola.r * 2}px`;
          botao.style.height = `${bola.r * 2}px`;
        }
      }
    };
    quadro = window.requestAnimationFrame(desenhar);

    return () => {
      window.cancelAnimationFrame(quadro);
      observador?.disconnect();
      window.removeEventListener("resize", medir);
      palco.removeEventListener("pointermove", aoMover);
      palco.removeEventListener("pointerdown", aoApertar);
      palco.removeEventListener("pointerup", aoSoltar);
      palco.removeEventListener("pointercancel", aoCancelar);
      palco.removeEventListener("pointerleave", aoSair);
      canvas.removeEventListener("webglcontextlost", aoPerder);
      motor.liberar();
      canvas.remove();
    };
  }, [parado]);

  const emCss = parado || semWebgl;
  return (
    <div
      ref={cenaRef}
      className={css.cena}
      data-fase={fase}
      data-mudo={mudo}
      data-forma={silhueta ? "forma" : texto ? "texto" : "gota"}
      data-silhueta={silhueta?.id}
      data-webgl={!emCss}
      style={SANGRA}
    >
      {emCss ? (
        <>
          <div className={css.cenaOrbe}>
            <OrbeVoz fase={fase} nivel={nivel} parado={parado} mudo={mudo} />
          </div>
          {silhueta ? (
            <svg
              className={css.formaCss}
              viewBox="0 0 24 24"
              aria-hidden="true"
              focusable="false"
              strokeWidth={silhueta.traco ?? TRACO_FORMA}
              key={silhueta.id}
            >
              {silhueta.nos.map((no, indice) => (
                <path key={indice} d={no.d} pathLength={1} data-cheio={no.cheio ? "" : undefined} style={{ "--i": indice } as CSSProperties} />
              ))}
            </svg>
          ) : texto ? (
            <p className={css.destaqueCss} aria-hidden="true" key={texto}>
              {texto}
            </p>
          ) : null}
        </>
      ) : null}
      {aoTocar ? <button ref={acao} type="button" className={css.cenaAcao} onClick={() => aoTocar()} aria-label={rotuloToque} /> : null}
      <span className="sr-only" aria-live="polite">
        {silhueta ? `Na tela: desenho de ${silhueta.rotulo}` : texto ? `Na tela: ${texto}` : ""}
      </span>
    </div>
  );
}
