"use client";

import { Calculator, Check, Eye, Lightbulb, PencilLine, RotateCcw, X } from "lucide-react";
import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { confereResposta } from "@/lib/leitura/pratica";
import { Bolso } from "./bolso";

// Exercício dentro da resposta: o aluno responde ali mesmo, confere, pede dica ou vê a resolução.
// A resposta esperada vem junto do texto (é prática, não prova); ela só aparece depois de tentar.
type Estado = "aberto" | "certo" | "errado" | "revelado";

const PEDACOS = Array.from({ length: 10 }, (_, indice) => indice);

export function Pratica({
  chave,
  pergunta,
  resposta,
  dica,
  explicacao,
}: {
  // Texto da pergunta: dá nome ao rascunho deste exercício.
  chave: string;
  pergunta: ReactNode;
  resposta: string;
  dica?: ReactNode;
  explicacao?: ReactNode;
}) {
  const id = useId();
  const [valor, setValor] = useState("");
  const [estado, setEstado] = useState<Estado>("aberto");
  const [erros, setErros] = useState(0);
  const [verDica, setVerDica] = useState(false);
  // Key do formulário quando erra: remonta a linha e a animação de "errado" toca a cada tentativa.
  const [tentativa, setTentativa] = useState(0);
  // O rascunho abre sozinho ao lado da pergunta; a pessoa pode esconder.
  const [lado, setLado] = useState(true);

  const terminou = estado === "certo" || estado === "revelado";
  // A resposta pode vir com variantes aceitas separadas por "|"; a primeira é a que aparece na resolução.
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

  // Dica libera depois do primeiro erro; a resolução, depois do segundo.
  function recomecar() {
    setValor("");
    setEstado("aberto");
    setErros(0);
    setVerDica(false);
  }

  return (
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
        ) : (
          <button type="button" className="pratica-link" aria-pressed={lado} aria-controls={`${id}-lado`} onClick={() => setLado((valor) => !valor)}>
            <Calculator size={13} aria-hidden="true" /> {lado ? "Esconder rascunho" : "Rascunho"}
          </button>
        )}
      </header>
      <div className="pratica-miolo" data-lado={lado && !terminou}>
      <div className="pratica-corpo">
      <div className="pratica-pergunta">{pergunta}</div>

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
          {erros === 0 && lado ? <span className="pratica-ajuda">Use o rascunho ao lado; o resultado vem direto para cá.</span> : null}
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
      {lado && !terminou ? (
        <aside id={`${id}-lado`} className="pratica-lado" aria-label="Rascunho do exercício">
          <Bolso aberto fechar={() => setLado(false)} chave={chave} usar={(texto) => setValor(texto)} />
        </aside>
      ) : null}
      </div>
    </section>
  );
}
