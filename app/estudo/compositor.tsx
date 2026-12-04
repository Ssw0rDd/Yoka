"use client";

import { ArrowUp, GraduationCap, Loader2, MessageSquareQuote, Mic, Square, X } from "lucide-react";
import { IconeEstudo } from "../ui/icones-estudo";
import Link from "next/link";
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { Ferramenta } from "../ui/ferramentas";
import type { Voz } from "./usar-voz";
import { SeletorModelo, type OpcaoModelo } from "./seletor-modelo";
import css from "./estudio.module.css";

type Modo = "perguntar" | "explicar_de_volta";
type Gerar = "prova" | "cartoes" | "desafio" | "resumo";

type Props = {
  rascunho: string;
  setRascunho: (valor: string | ((atual: string) => string)) => void;
  ocupado: boolean;
  bloqueado: boolean;
  temTutor: boolean;
  restantes: number;
  voz: Voz;
  podeVoz: boolean;
  // Título do chat onde a resposta está chegando agora, se não for este.
  respondendoEm: string | null;
  irParaResposta: () => void;
  citacao: string;
  modelos: OpcaoModelo[];
  modelo: string;
  escolherModelo: (id: string) => Promise<void>;
  tirarCitacao: () => void;
  enviar: (texto: string, modo: Modo) => void;
  gerar: (tipo: Gerar) => void;
  abrirAba: (aba: Ferramenta) => void;
  parar: () => void;
};

const ATALHOS: { id: Ferramenta; rotulo: string; cor: string; acao: { gerar: Gerar } | { aba: Ferramenta } }[] = [
  { id: "prova", rotulo: "Gerar prova", cor: "var(--c-prova)", acao: { gerar: "prova" } },
  { id: "cartoes", rotulo: "Criar cartões", cor: "var(--c-cartoes)", acao: { gerar: "cartoes" } },
  { id: "mapa", rotulo: "Ver no mapa", cor: "var(--c-mapa)", acao: { aba: "mapa" } },
  { id: "resumo", rotulo: "Resumir", cor: "var(--c-resumo)", acao: { gerar: "resumo" } },
  { id: "desafio", rotulo: "Desafio rápido", cor: "var(--c-desafio)", acao: { gerar: "desafio" } },
];

// Mesmo limite de caracteres que o servidor aceita por pergunta; o contador só aparece perto dele.
const TETO = 4000;

// Campo de pergunta do estúdio, com os atalhos de estudo em cima e microfone/enviar embaixo.
export function Compositor({ rascunho, setRascunho, ocupado, bloqueado, temTutor, restantes, voz, podeVoz, respondendoEm, irParaResposta, citacao, modelos, modelo, escolherModelo, tirarCitacao, enviar, gerar, abrirAba, parar }: Props) {
  const campo = useRef<HTMLTextAreaElement>(null);
  const [modo, setModo] = useState<Modo>("perguntar");
  const semCota = restantes <= 0;
  const podeEnviar = rascunho.trim().length > 0 && !ocupado && !respondendoEm && !bloqueado && !semCota;

  // O campo cresce com o texto, inclusive quando a pergunta volta depois de uma falha.
  useLayoutEffect(() => {
    const alvo = campo.current;
    if (!alvo) return;
    alvo.style.height = "auto";
    alvo.style.height = `${Math.min(alvo.scrollHeight, 200)}px`;
  }, [rascunho]);

  function mandar() {
    if (!podeEnviar) return;
    enviar(rascunho.trim(), modo);
    // "Explicar de volta" vale para uma mensagem só.
    setModo("perguntar");
  }

  const placeholder = bloqueado
    ? "A Yoka está em manutenção. Volte em instantes."
    : semCota
      ? "Suas perguntas de hoje acabaram."
      : modo === "explicar_de_volta"
        ? "Explique com suas palavras o que entendeu. Eu comparo com o que vimos."
        : citacao
          ? "O que você quer saber sobre esse trecho?"
          : "Pergunte, tire uma dúvida ou peça uma prova…";

  return (
    <div className={css.compositorArea}>
      {temTutor && !bloqueado ? (
        <div className={css.atalhos} role="toolbar" aria-label="Próximos passos">
          {ATALHOS.map((atalho, indice) => (
            <button
              key={atalho.id}
              type="button"
              className="y-chip"
              style={{ "--chip-cor": atalho.cor, "--i": indice } as CSSProperties}
              disabled={ocupado || ("gerar" in atalho.acao && semCota)}
              onClick={() => ("gerar" in atalho.acao ? gerar(atalho.acao.gerar) : abrirAba(atalho.acao.aba))}
            >
              <IconeEstudo ferramenta={atalho.id} tamanho={15} />
              {atalho.rotulo}
            </button>
          ))}
          <button
            type="button"
            className="y-chip"
            style={{ "--chip-cor": "var(--roxo-texto)", "--i": ATALHOS.length } as CSSProperties}
            aria-pressed={modo === "explicar_de_volta"}
            data-ativo={modo === "explicar_de_volta"}
            disabled={ocupado}
            onClick={() => {
              setModo((atual) => (atual === "explicar_de_volta" ? "perguntar" : "explicar_de_volta"));
              campo.current?.focus();
            }}
          >
            <GraduationCap size={14} aria-hidden="true" />
            Explicar de volta
          </button>
        </div>
      ) : null}

      {respondendoEm ? (
        <div className={css.emOutroChat} role="status">
          <span className={css.itemSinal} data-tipo="respondendo" aria-hidden="true"><i /><i /><i /></span>
          <span>A Yoka está respondendo em <strong>“{respondendoEm}”</strong>. Dá para escrever; o envio libera quando ela terminar.</span>
          <button type="button" className="y-btn y-btn--suave y-btn--sm" onClick={irParaResposta}>Ver</button>
        </div>
      ) : null}
      <form
        className={css.compositor}
        data-modo={modo}
        data-gravando={voz.gravando}
        onSubmit={(evento) => {
          evento.preventDefault();
          mandar();
        }}
      >
        {modo === "explicar_de_volta" ? (
          <div className={css.modoFaixa}>
            <GraduationCap size={14} aria-hidden="true" />
            <span>Modo explicar de volta</span>
            <button type="button" aria-label="Sair do modo explicar de volta" onClick={() => setModo("perguntar")}>
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        ) : null}
        {citacao && modo === "perguntar" ? (
          <div className={css.citacao}>
            <MessageSquareQuote size={14} aria-hidden="true" />
            <span className={css.citacaoTexto}>
              <small>Sobre este trecho</small>
              “{citacao}”
            </span>
            <button type="button" aria-label="Tirar o trecho da pergunta" onClick={tirarCitacao}>
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        ) : null}
        <label htmlFor="compositor-campo" className="sr-only">Sua mensagem</label>
        <textarea
          id="compositor-campo"
          ref={campo}
          rows={1}
          value={rascunho}
          maxLength={TETO}
          placeholder={placeholder}
          disabled={bloqueado}
          onChange={(evento) => setRascunho(evento.currentTarget.value)}
          onKeyDown={(evento) => {
            if (evento.key === "Enter" && !evento.shiftKey && !evento.nativeEvent.isComposing) {
              evento.preventDefault();
              mandar();
            }
          }}
        />
        <div className={css.compositorBase}>
          <span className={css.compositorDica}>
            {voz.gravando ? (
              <span className={css.gravandoTexto}><i aria-hidden="true" /> Gravando… toque no microfone para parar</span>
            ) : voz.transcrevendo ? (
              <span><Loader2 size={13} className={css.girando} aria-hidden="true" /> Transcrevendo…</span>
            ) : semCota ? (
              <Link href="/planos">Ver planos para continuar hoje</Link>
            ) : rascunho.length > TETO - 400 ? (
              `${rascunho.length}/${TETO}`
            ) : modelos.length > 0 ? (
              <SeletorModelo modelos={modelos} atual={modelo} escolher={escolherModelo} desativado={ocupado} />
            ) : null}
          </span>
          {podeVoz ? (
            <button
              type="button"
              className={css.botaoMic}
              data-gravando={voz.gravando}
              aria-label={voz.gravando ? "Parar de gravar" : voz.transcrevendo ? "Cancelar a transcrição" : "Ditar pelo microfone"}
              aria-pressed={voz.gravando}
              disabled={bloqueado || ocupado}
              onClick={() =>
                void voz.alternarGravacao((texto) => {
                  setRascunho((atual) => (atual.trim() ? `${atual.trimEnd()} ${texto}` : texto));
                  campo.current?.focus();
                })
              }
            >
              {voz.transcrevendo ? <Loader2 size={18} className={css.girando} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
            </button>
          ) : null}
          {ocupado ? (
            <button type="button" className={css.botaoEnviar} data-parar="true" aria-label="Parar a resposta" onClick={parar}>
              <Square size={14} fill="currentColor" aria-hidden="true" />
            </button>
          ) : (
            <button type="submit" className={css.botaoEnviar} aria-label="Enviar" disabled={!podeEnviar}>
              <ArrowUp size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
