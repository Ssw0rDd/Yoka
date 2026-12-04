"use client";

import { ClipboardList, Library, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { IconeYoka } from "../componentes/marca";
import estilo from "./entrar.module.css";

// A explicação que a Yoka "digita". Partes com `destaque` aparecem marcadas (termo ou alerta).
const PARTES: { texto: string; destaque?: "alerta" | "termo" }[] = [
  { texto: "A planta usa a luz para transformar " },
  { texto: "gás carbônico e água", destaque: "termo" },
  { texto: " em glicose. O oxigênio sai como sobra. " },
  { texto: "Atenção:", destaque: "alerta" },
  { texto: " sem luz, essa etapa para." },
];
const TOTAL = PARTES.reduce((soma, parte) => soma + parte.texto.length, 0);

// Etapas: 0 nada, 1 pergunta, 2 pensando, 3 digitando, 4 fonte, 5 prova.
const ESPERA = [500, 900, 1100, 0, 900, 0];

// Onde cada parte começa no texto inteiro.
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

// Demonstração animada na vitrine do login. Para quando a pessoa vai mexer no formulário (pausada),
// para a animação não disputar atenção com quem está digitando.
export function CenaEstudo({ pausada }: { pausada: boolean }) {
  const [etapa, setEtapa] = useState(0);
  const [letras, setLetras] = useState(0);

  // Um timer por vez: cada etapa agenda a próxima. Na etapa 3, digita 2 letras a cada 28ms até o fim.
  useEffect(() => {
    if (pausada) return;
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
  }, [etapa, letras, pausada]);

  return (
    <div className={estilo.cena} data-pausada={pausada} aria-hidden="true">
      <div className={estilo.cenaTopo}>
        <span className={estilo.cenaPontos}><i /><i /><i /></span>
        <span className={estilo.cenaTitulo}>Fotossíntese</span>
        <span className={estilo.cenaVivo} data-pausada={pausada}>
          <i /> {pausada ? "Pausado" : "Ao vivo"}
        </span>
      </div>
      <div className={estilo.cenaCorpo}>
        {etapa >= 1 ? <p className={estilo.falaAluno}>Explique como funciona a fotossíntese.</p> : null}
        {etapa === 2 ? (
          <div className={estilo.pensando}>
            <IconeYoka tamanho={22} />
            <span className={estilo.pensandoPontos}><i /><i /><i /></span>
            <span>Pensando…</span>
          </div>
        ) : null}
        {etapa >= 3 ? (
          <div className={estilo.falaYoka}>
            <IconeYoka tamanho={22} />
            <p>
              <TextoDigitado letras={letras} />
              {etapa === 3 && !pausada ? <span className={estilo.cursor} /> : null}
            </p>
          </div>
        ) : null}
        {etapa >= 4 ? (
          <span className={estilo.fonte}>
            <Library size={13} /> Wikipédia · Fotossíntese
          </span>
        ) : null}
        {etapa >= 5 ? (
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
