"use client";

import { Calculator, Check, Eye, Lightbulb, PencilLine, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { confereResposta } from "@/lib/leitura/pratica";
import { Bolso } from "./bolso";

type Estado = "aberto" | "certo" | "errado" | "revelado";

const PEDACOS = Array.from({ length: 10 }, (_, indice) => indice);

const VAO_ICONE = 52;
const LARGURA_BOLSO = 290;
type Lugar = { icone: "fora" | "dentro"; bolsoX: number };

function bordaDireita(elemento: HTMLElement): number {
  for (let pai = elemento.parentElement; pai; pai = pai.parentElement) {
    const estilo = getComputedStyle(pai);
    if (/(auto|scroll|hidden)/.test(estilo.overflowX + estilo.overflowY)) return pai.getBoundingClientRect().left + pai.clientWidth;
  }
  return window.innerWidth;
}

export function Pratica({
  chave,
  pergunta,
  resposta,
  dica,
  explicacao,
  alternativas,
}: {
  chave: string;
  pergunta: ReactNode;
  resposta: string;
  dica?: ReactNode;
  explicacao?: ReactNode;
  alternativas?: { letra: string; texto: ReactNode }[];
}) {
  const id = useId();
  const [valor, setValor] = useState("");
  const [estado, setEstado] = useState<Estado>("aberto");
  const [erros, setErros] = useState(0);
  const [verDica, setVerDica] = useState(false);
  const [erradas, setErradas] = useState<string[]>([]);
  const [tentativa, setTentativa] = useState(0);
  const [lado, setLado] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const [lugar, setLugar] = useState<Lugar>({ icone: "fora", bolsoX: VAO_ICONE });

  const medir = useCallback(() => {
    const elemento = caixa.current;
    if (!elemento) return;
    const card = elemento.getBoundingClientRect();
    const sobra = bordaDireita(elemento) - card.right;
    const icone = sobra >= VAO_ICONE ? "fora" : "dentro";
    const bolsoX = Math.max(0, Math.min(card.width + (icone === "fora" ? VAO_ICONE : 8), card.width + sobra - LARGURA_BOLSO - 8));
    setLugar((antes) => (antes.icone === icone && antes.bolsoX === bolsoX ? antes : { icone, bolsoX }));
  }, []);

  useEffect(() => {
    const quadro = window.requestAnimationFrame(medir);
    window.addEventListener("resize", medir);
    const observador = typeof ResizeObserver === "function" && caixa.current ? new ResizeObserver(medir) : null;
    if (caixa.current) observador?.observe(caixa.current);
    return () => {
      window.cancelAnimationFrame(quadro);
      window.removeEventListener("resize", medir);
      observador?.disconnect();
    };
  }, [medir]);

  const terminou = estado === "certo" || estado === "revelado";
  const principal = resposta.split("|")[0]!.trim();

  function conferir() {
    if (!valor.trim() || terminou) return;
    setTentativa((atual) => atual + 1);
    if (confereResposta(valor, resposta)) {
      setEstado("certo");
    } else {
      setEstado("errado");
      setErros((atual) => atual + 1);
    }
  }

  function escolher(letra: string) {
    if (terminou || erradas.includes(letra)) return;
    setValor(letra);
    setTentativa((atual) => atual + 1);
    if (confereResposta(letra, resposta)) {
      setEstado("certo");
    } else {
      setEstado("errado");
      setErros((atual) => atual + 1);
      setErradas((lista) => [...lista, letra]);
    }
  }

  function recomecar() {
    setValor("");
    setEstado("aberto");
    setErros(0);
    setVerDica(false);
    setErradas([]);
  }

  return (
    <div ref={caixa} className="pratica-lugar" data-icone={lugar.icone} style={{ "--bolso-x": `${lugar.bolsoX}px` } as CSSProperties}>
    <section className="pratica" data-estado={estado} aria-labelledby={`${id}-titulo`}>
      <header className="pratica-topo">
        <span className="pratica-selo" aria-hidden="true">
          <PencilLine size={14} />
        </span>
        <span id={`${id}-titulo`} className="pratica-kicker">Tente agora</span>
        {terminou ? (
          <button type="button" className="pratica-link" onClick={recomecar}>
            <RotateCcw size={13} aria-hidden="true" /> De novo
          </button>
        ) : null}
      </header>
      <div className="pratica-corpo">
      <div className="pratica-pergunta">{pergunta}</div>

      {alternativas?.length ? (
        <div className="pratica-alternativas" role="group" aria-label="Alternativas" aria-describedby={`${id}-retorno`}>
          {alternativas.map((alternativa) => {
            const errada = erradas.includes(alternativa.letra);
            const certa = terminou && alternativa.letra === principal;
            return (
              <button
                key={`${alternativa.letra}-${errada}`}
                type="button"
                className="pratica-alternativa"
                data-errada={errada}
                data-certa={certa}
                disabled={terminou || errada}
                aria-pressed={valor === alternativa.letra}
                onClick={() => escolher(alternativa.letra)}
              >
                <span className="pratica-letra">{alternativa.letra}</span>
                <span>{alternativa.texto}</span>
              </button>
            );
          })}
        </div>
      ) : (
      <form
        className="pratica-linha"
        key={estado === "errado" ? tentativa : "fixo"}
        onSubmit={(evento) => {
          evento.preventDefault();
          conferir();
        }}
      >
        <label htmlFor={`${id}-resposta`} className="sr-only">Sua resposta</label>
        <input
          id={`${id}-resposta`}
          className="pratica-campo"
          value={terminou && estado === "revelado" && !valor ? principal : valor}
          placeholder="Sua resposta"
          autoComplete="off"
          spellCheck={false}
          maxLength={120}
          readOnly={terminou}
          aria-invalid={estado === "errado"}
          aria-describedby={`${id}-retorno`}
          onChange={(evento) => {
            setValor(evento.currentTarget.value);
            if (estado === "errado") setEstado("aberto");
          }}
        />
        {terminou ? null : (
          <button type="submit" className="y-btn y-btn--primario y-btn--sm" disabled={!valor.trim()}>
            Conferir
          </button>
        )}
      </form>
      )}

      <div id={`${id}-retorno`} className="pratica-retorno" aria-live="polite">
        {estado === "certo" ? (
          <p className="pratica-certo">
            <span className="pratica-icone" aria-hidden="true">
              <Check size={14} strokeWidth={3} />
              {PEDACOS.map((indice) => (
                <i key={indice} style={{ "--i": indice } as CSSProperties} />
              ))}
            </span>
            {erros === 0 ? "Isso! Acertou de primeira." : "Isso! Agora foi."}
          </p>
        ) : null}
        {estado === "errado" ? (
          <p className="pratica-errado">
            <X size={14} strokeWidth={3} aria-hidden="true" />
            Ainda não. {erros >= 2 ? "Quer ver a resolução?" : dica ? "Uma dica pode ajudar." : "Confira a conta e tente de novo."}
          </p>
        ) : null}
      </div>

      {!terminou ? (
        <div className="pratica-acoes">
          {dica && !verDica && erros >= 1 ? (
            <button type="button" className="pratica-link" onClick={() => setVerDica(true)}>
              <Lightbulb size={13} aria-hidden="true" /> Ver dica
            </button>
          ) : null}
          {erros >= 2 ? (
            <button type="button" className="pratica-link" onClick={() => setEstado("revelado")}>
              <Eye size={13} aria-hidden="true" /> Ver resolução
            </button>
          ) : null}
          {erros === 0 && lado ? <span className="pratica-ajuda">O resultado da calculadora vem direto para cá.</span> : null}
        </div>
      ) : null}

      {verDica && dica && !terminou ? (
        <div className="pratica-dica">
          <Lightbulb size={14} aria-hidden="true" />
          <div>{dica}</div>
        </div>
      ) : null}

      {terminou ? (
        <div className="pratica-resolucao">
          <p className="pratica-resposta">
            Resposta: <strong>{principal}</strong>
          </p>
          {explicacao ? <div>{explicacao}</div> : null}
        </div>
      ) : null}
      </div>
    </section>
      {terminou ? null : (
        <button
          type="button"
          className="pratica-ferramenta"
          aria-expanded={lado}
          aria-controls={`${id}-lado`}
          aria-label={lado ? "Fechar calculadora e rascunho" : "Abrir calculadora e rascunho"}
          title={lado ? "Fechar calculadora" : "Calculadora e rascunho"}
          onClick={() => setLado((valor) => !valor)}
        >
          {lado ? <X size={17} aria-hidden="true" /> : <Calculator size={17} aria-hidden="true" />}
        </button>
      )}
      {lado && !terminou ? (
        <aside id={`${id}-lado`} className="pratica-lado" aria-label="Calculadora e rascunho do exercício">
          <Bolso aberto focar fechar={() => setLado(false)} chave={chave} usar={(texto) => setValor(texto)} />
        </aside>
      ) : null}
    </div>
  );
}
