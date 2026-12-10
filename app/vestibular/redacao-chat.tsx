"use client";

import { PenLine, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { mensagemDe } from "@/lib/cliente/api";
import { apiPreparo } from "@/lib/cliente/preparo";
import type { ChatPublico } from "@/lib/diario/diario";
import { linhasEstimadas, MIN_CARACTERES } from "@/lib/redacao/medidas";
import v from "./vestibular.module.css";

type Props = {
  chat: ChatPublico;
  temaInicial: string;
  ocupado: boolean;
  restantes: number;
  fechar: () => void;
  corrigida: (chat: ChatPublico) => void;
  avisar: (texto: string, tipo: "ok" | "erro") => void;
};

const chaveRascunho = (chatId: string) => `yoka-redacao-chat-${chatId}`;
const chaveTema = (chatId: string) => `yoka-redacao-chat-tema-${chatId}`;

export function RedacaoNoChat({ chat, temaInicial, ocupado, restantes, fechar, corrigida, avisar }: Props) {
  const [tema, setTema] = useState(() => {
    try {
      const guardado = localStorage.getItem(chaveTema(chat.id));
      return guardado && localStorage.getItem(chaveRascunho(chat.id))?.trim() ? guardado.slice(0, 200) : temaInicial;
    } catch { return temaInicial; }
  });
  const [texto, setTexto] = useState(() => {
    try { return localStorage.getItem(chaveRascunho(chat.id)) ?? ""; } catch { return ""; }
  });
  const [enviando, setEnviando] = useState(false);
  const campo = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try { localStorage.setItem(chaveRascunho(chat.id), texto); } catch { }
  }, [texto, chat.id]);

  useEffect(() => {
    try { localStorage.setItem(chaveTema(chat.id), tema); } catch { }
  }, [tema, chat.id]);

  useEffect(() => {
    campo.current?.focus({ preventScroll: true });
  }, []);

  const linhas = texto.trim() ? linhasEstimadas(texto.trim()) : 0;
  const pronto = tema.trim().length >= 5 && texto.trim().length >= MIN_CARACTERES && linhas >= 7;

  const corrigir = async () => {
    if (!pronto || enviando || ocupado) return;
    setEnviando(true);
    try {
      const { chat: novo, redacao } = await apiPreparo.corrigirRedacao(tema.trim(), texto, chat.id);
      try {
        localStorage.removeItem(chaveRascunho(chat.id));
        localStorage.removeItem(chaveTema(chat.id));
      } catch { }
      if (novo) corrigida(novo);
      avisar(`Nota estimada: ${redacao.total} de 1000. A correção está na conversa.`, "ok");
      fechar();
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui corrigir. Seu texto continua aqui."), "erro");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <section className={v.redacao} aria-label="Redação">
      <div className={v.redacaoTopo}>
        <strong><PenLine size={16} aria-hidden="true" /> Redação no modelo ENEM</strong>
        <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Fechar a redação" onClick={fechar}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className={v.redacaoCorpo}>
        <label>
          <span className="y-rotulo">Tema</span>
          <input className="y-campo" value={tema} maxLength={200} placeholder="O tema que a Yoka propôs ou um seu" onChange={(evento) => setTema(evento.currentTarget.value)} />
        </label>
        <label>
          <span className="y-rotulo">Seu texto</span>
          <textarea
            ref={campo}
            className={`y-campo ${v.redacaoCampo}`}
            value={texto}
            maxLength={6000}
            placeholder="Introdução com tese, dois parágrafos de desenvolvimento e conclusão com proposta de intervenção (agente, ação, meio, efeito e detalhamento)."
            onChange={(evento) => setTexto(evento.currentTarget.value)}
          />
        </label>
      </div>
      <div className={v.redacaoRodape}>
        <span className={v.linhas} data-fora={linhas > 0 && (linhas < 7 || linhas > 30)}>
          ≈ {linhas} de 30 linhas{linhas > 0 && linhas < 7 ? " (mínimo 7)" : linhas > 30 ? " (passou da folha)" : ""} · gasta 1 pergunta
        </span>
        <button
          type="button"
          className="y-btn y-btn--primario y-btn--sm"
          disabled={!pronto || enviando || ocupado || restantes < 1}
          data-carregando={enviando}
          onClick={() => void corrigir()}
        >
          <PenLine size={15} aria-hidden="true" /> {restantes < 1 ? "Sem perguntas hoje" : "Corrigir"}
        </button>
      </div>
    </section>
  );
}
