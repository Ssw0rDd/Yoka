"use client";

import { ClipboardList, Library, Sparkles } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { IconeYoka } from "../componentes/marca";
import estilo from "./entrar.module.css";

const PARTES: { texto: string; destaque?: "alerta" | "termo" }[] = [
  { texto: "A planta usa a luz para transformar " },
  { texto: "gás carbônico e água", destaque: "termo" },
  { texto: " em glicose. O oxigênio sai como sobra. " },
  { texto: "Atenção:", destaque: "alerta" },
  { texto: " sem luz, essa etapa para." },
];
const TOTAL = PARTES.reduce((soma, parte) => soma + parte.texto.length, 0);

const ESPERA = [500, 900, 1100, 0, 900, 0];

const INICIOS = PARTES.map((_, indice) => PARTES.slice(0, indice).reduce((soma, parte) => soma + parte.texto.length, 0));

function TextoDigitado({ letras }: { letras: number }) {
  return (
    <>
      {PARTES.map((parte, indice) => {
        const resto = letras - INICIOS[indice]!;
        if (resto <= 0) return null;
        const pedaco = parte.texto.slice(0, resto);
        if (parte.destaque === "termo") return <strong key={indice} className={estilo.termo}>{pedaco}</strong>;
        if (parte.destaque === "alerta") return <strong key={indice} className={estilo.alerta}>{pedaco}</strong>;
        return <span key={indice}>{pedaco}</span>;
      })}
    </>
  );
}

const CONSULTA_MOVIMENTO = "(prefers-reduced-motion: reduce)";

function assinarMovimento(avisar: () => void) {
  const consulta = window.matchMedia?.(CONSULTA_MOVIMENTO);
  consulta?.addEventListener("change", avisar);
  return () => consulta?.removeEventListener("change", avisar);
}

function prefereMenosMovimento() {
  return window.matchMedia?.(CONSULTA_MOVIMENTO).matches === true;
}

const CONSULTA_LARGA = "(min-width: 960px)";

function assinarLargura(avisar: () => void) {
  const consulta = window.matchMedia?.(CONSULTA_LARGA);
  consulta?.addEventListener("change", avisar);
  return () => consulta?.removeEventListener("change", avisar);
}

function telaLarga() {
  return window.matchMedia?.(CONSULTA_LARGA).matches === true;
}

export function CenaEstudo({ pausada }: { pausada: boolean }) {
  const [etapa, setEtapa] = useState(0);
  const [letras, setLetras] = useState(0);
  const reduzir = useSyncExternalStore(assinarMovimento, prefereMenosMovimento, () => false);
  const larga = useSyncExternalStore(assinarLargura, telaLarga, () => true);
  const etapaVista = reduzir ? 5 : etapa;
  const letrasVistas = reduzir ? TOTAL : letras;

  useEffect(() => {
    if (pausada || reduzir || !larga) return;
    if (etapa === 3) {
      if (letras >= TOTAL) {
        const t = window.setTimeout(() => setEtapa(4), 500);
        return () => window.clearTimeout(t);
      }
      const t = window.setTimeout(() => setLetras((atual) => Math.min(TOTAL, atual + 2)), 28);
      return () => window.clearTimeout(t);
    }
    if (etapa >= 5) return;
    const t = window.setTimeout(() => setEtapa((atual) => atual + 1), ESPERA[etapa] ?? 900);
    return () => window.clearTimeout(t);
  }, [etapa, letras, pausada, reduzir, larga]);

  if (!larga) return null;

  return (
    <div className={estilo.cena} data-pausada={pausada} aria-hidden="true">
      <div className={estilo.cenaTopo}>
        <span className={estilo.cenaPontos}><i /><i /><i /></span>
        <span className={estilo.cenaTitulo}>Fotossíntese</span>
        <span className={estilo.cenaVivo} data-pausada={pausada}>
          <i /> {pausada && !reduzir ? "Pausado" : "Exemplo"}
        </span>
      </div>
      <div className={estilo.cenaCorpo}>
        {etapaVista >= 1 ? <p className={estilo.falaAluno}>Explique a fotossíntese do jeito que cai no ENEM.</p> : null}
        {etapaVista === 2 ? (
          <div className={estilo.pensando}>
            <IconeYoka tamanho={22} />
            <span className={estilo.pensandoPontos}><i /><i /><i /></span>
            <span>Pensando…</span>
          </div>
        ) : null}
        {etapaVista >= 3 ? (
          <div className={estilo.falaYoka}>
            <IconeYoka tamanho={22} />
            <p>
              <TextoDigitado letras={letrasVistas} />
              {etapaVista === 3 && !pausada ? <span className={estilo.cursor} /> : null}
            </p>
          </div>
        ) : null}
        {etapaVista >= 4 ? (
          <span className={estilo.fonte}>
            <Library size={13} /> Wikipédia · Fotossíntese
          </span>
        ) : null}
        {etapaVista >= 5 ? (
          <div className={estilo.miniProva}>
            <span className={estilo.miniIcone}><ClipboardList size={16} /></span>
            <div>
              <strong>Prova de fixação</strong>
              <span>4 questões · corrigida</span>
              <span className={estilo.miniBarra}><i /></span>
            </div>
            <span className={estilo.miniNota}>
              9,5<small>/10</small>
            </span>
          </div>
        ) : null}
      </div>
      <div className={estilo.cenaRodape}>
        <Sparkles size={13} /> Uma dúvida vira aula, prova e cartão.
      </div>
    </div>
  );
}
