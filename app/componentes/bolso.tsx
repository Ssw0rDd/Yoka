"use client";

import { Calculator, Delete, NotebookPen, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { avaliar, formatarNumero } from "@/lib/leitura/conta";
import { Segmento } from "../ui/segmento";
import css from "./bolso.module.css";

// Ferramentas de bolso: calculadora e rascunho dentro da página, para o aluno não sair do site.
type Aba = "conta" | "rascunho";
type Conta = { expressao: string; resultado: string };

const TECLAS: { rotulo: string; insere?: string; acao?: "limpar" | "apagar" | "igual"; tipo?: "op" | "fn" | "igual" }[] = [
  { rotulo: "C", acao: "limpar", tipo: "fn" },
  { rotulo: "(", insere: "(", tipo: "fn" },
  { rotulo: ")", insere: ")", tipo: "fn" },
  { rotulo: "÷", insere: "÷", tipo: "op" },
  { rotulo: "7", insere: "7" },
  { rotulo: "8", insere: "8" },
  { rotulo: "9", insere: "9" },
  { rotulo: "×", insere: "×", tipo: "op" },
  { rotulo: "4", insere: "4" },
  { rotulo: "5", insere: "5" },
  { rotulo: "6", insere: "6" },
  { rotulo: "−", insere: "-", tipo: "op" },
  { rotulo: "1", insere: "1" },
  { rotulo: "2", insere: "2" },
  { rotulo: "3", insere: "3" },
  { rotulo: "+", insere: "+", tipo: "op" },
  { rotulo: "x²", insere: "^2", tipo: "fn" },
  { rotulo: "0", insere: "0" },
  { rotulo: ",", insere: "," },
  { rotulo: "=", acao: "igual", tipo: "igual" },
  { rotulo: "√", insere: "√(", tipo: "fn" },
  { rotulo: "^", insere: "^", tipo: "fn" },
  { rotulo: "π", insere: "π", tipo: "fn" },
  { rotulo: "⌫", acao: "apagar", tipo: "fn" },
];

function chaveRascunho(chave: string) {
  return `yoka-rascunho:${chave}`;
}

// chave: identifica o rascunho (um por exercício). focar: põe o cursor na calculadora ao abrir.
export function Bolso({ aberto, fechar, chave, usar, focar = false }: { aberto: boolean; fechar: () => void; chave: string; usar: (texto: string) => void; focar?: boolean }) {
  const [aba, setAba] = useState<Aba>("conta");
  const [expressao, setExpressao] = useState("");
  const [historico, setHistorico] = useState<Conta[]>([]);
  const [rascunho, setRascunho] = useState("");
  // Vira key do visor: cada "=" numa conta inválida remonta o visor e a animação de erro toca de novo.
  const [pulso, setPulso] = useState(0);
  const campo = useRef<HTMLInputElement>(null);
  const painel = useRef<HTMLDivElement>(null);

  // Rascunho por chat, guardado neste navegador.
  useEffect(() => {
    if (!aberto) return;
    const quadro = window.requestAnimationFrame(() => {
      try {
        setRascunho(window.localStorage.getItem(chaveRascunho(chave)) ?? "");
      } catch {
        setRascunho("");
      }
    });
    return () => window.cancelAnimationFrame(quadro);
  }, [aberto, chave]);

  useEffect(() => {
    if (!aberto) return;
    // Esc só fecha com o foco dentro do bolso; fora dele, o Esc é da página (folha de prova, modal).
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape" && painel.current?.contains(document.activeElement)) fechar();
    };
    document.addEventListener("keydown", tecla);
    const quadro = window.requestAnimationFrame(() => {
      if (focar) campo.current?.focus();
    });
    return () => {
      document.removeEventListener("keydown", tecla);
      window.cancelAnimationFrame(quadro);
    };
  }, [aberto, fechar, focar]);

  if (!aberto) return null;

  // A conta é avaliada a cada tecla para mostrar o resultado ao vivo; "=" só grava no histórico.
  const previa = expressao.trim() ? avaliar(expressao) : null;
  const resultado = previa?.ok ? formatarNumero(previa.valor) : "";

  function calcular() {
    if (!previa) return;
    if (!previa.ok) {
      setPulso((valor) => valor + 1);
      return;
    }
    const conta = { expressao: expressao.trim(), resultado: formatarNumero(previa.valor) };
    // Últimas 8 contas, sem repetir a mesma expressão; o resultado fica no visor para continuar a conta.
    setHistorico((lista) => [conta, ...lista.filter((item) => item.expressao !== conta.expressao)].slice(0, 8));
    setExpressao(conta.resultado);
  }

  function apertar(tecla: (typeof TECLAS)[number]) {
    if (tecla.acao === "limpar") setExpressao("");
    else if (tecla.acao === "apagar") setExpressao((atual) => atual.slice(0, -1));
    else if (tecla.acao === "igual") calcular();
    else if (tecla.insere) setExpressao((atual) => (atual + tecla.insere).slice(0, 200));
    campo.current?.focus();
  }

  function guardarRascunho(valor: string) {
    setRascunho(valor);
    try {
      window.localStorage.setItem(chaveRascunho(chave), valor);
    } catch {
      // Sem espaço: o rascunho vale enquanto a página estiver aberta.
    }
  }

  return (
    <div ref={painel} className={css.bolso} role="dialog" aria-label="Ferramentas de bolso">
      <header className={css.topo}>
        <Segmento
          rotulo="Ferramenta"
          valor={aba}
          mudar={setAba}
          className={css.abas}
          opcoes={[
            { valor: "conta", rotulo: <><Calculator size={14} aria-hidden="true" /> Calculadora</> },
            { valor: "rascunho", rotulo: <><NotebookPen size={14} aria-hidden="true" /> Rascunho</> },
          ]}
        />
        <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Fechar ferramentas" onClick={fechar}>
          <X size={16} aria-hidden="true" />
        </button>
      </header>

      {aba === "conta" ? (
        <div className={css.conta}>
          <div className={css.visor} data-erro={Boolean(previa && !previa.ok)} key={pulso}>
            <label htmlFor="bolso-conta" className="sr-only">Conta</label>
            <input
              ref={campo}
              id="bolso-conta"
              className={css.entrada}
              value={expressao}
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              placeholder="Ex.: (-7)^2 - 4·1·10"
              maxLength={200}
              onChange={(evento) => setExpressao(evento.currentTarget.value)}
              onKeyDown={(evento) => {
                if (evento.key === "Enter") {
                  evento.preventDefault();
                  calcular();
                }
              }}
            />
            <output className={css.resultado} htmlFor="bolso-conta" aria-live="polite">
              {previa ? (previa.ok ? <>= {resultado}</> : <span className={css.erro}>{previa.erro}</span>) : " "}
            </output>
          </div>
          <div className={css.teclas}>
            {TECLAS.map((tecla, indice) => (
              <button
                key={tecla.rotulo}
                type="button"
                className={css.tecla}
                data-tipo={tecla.tipo ?? "num"}
                style={{ "--i": indice } as CSSProperties}
                aria-label={tecla.acao === "apagar" ? "Apagar" : tecla.acao === "limpar" ? "Limpar" : undefined}
                onClick={() => apertar(tecla)}
              >
                {tecla.acao === "apagar" ? <Delete size={16} aria-hidden="true" /> : tecla.rotulo}
              </button>
            ))}
          </div>
          {resultado ? (
            <button type="button" className={`y-btn y-btn--suave y-btn--sm y-btn--bloco ${css.usar}`} onClick={() => usar(resultado)}>
              Usar {resultado} na resposta
            </button>
          ) : null}
          {historico.length > 0 ? (
            <ol className={css.historico} aria-label="Contas anteriores">
              {historico.map((item) => (
                <li key={item.expressao}>
                  <button type="button" onClick={() => setExpressao(item.expressao)}>
                    <span>{item.expressao}</span>
                    <strong>= {item.resultado}</strong>
                  </button>
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      ) : (
        <div className={css.rascunho}>
          <label htmlFor="bolso-rascunho" className="sr-only">Rascunho</label>
          <textarea
            id="bolso-rascunho"
            className={css.papel}
            value={rascunho}
            maxLength={8000}
            placeholder="Anote passos e contas deste exercício. Fica guardado só neste navegador."
            onChange={(evento) => guardarRascunho(evento.currentTarget.value)}
          />
          <p className={css.nota}>{rascunho.length > 0 ? "Guardado" : "Vazio"} · só neste navegador</p>
        </div>
      )}
    </div>
  );
}
