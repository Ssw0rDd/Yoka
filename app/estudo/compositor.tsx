"use client";

import { ArrowUp, GraduationCap, Loader2, MessageSquareQuote, Mic, Paperclip, Square, X } from "lucide-react";
import { IconeEstudo } from "../ui/icones-estudo";
import Link from "next/link";
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { ArquivoLido } from "@/lib/arquivos/texto";
import type { Ferramenta } from "../ui/ferramentas";
import type { Voz } from "./usar-voz";
import { SeletorModelo, type OpcaoModelo } from "./seletor-modelo";
import { ErroImagem, type ImagemAnexada } from "./imagem-envio";
import { ACEITA_ANEXO, ErroArquivo, ehImagem, prepararAnexo, primeiroArquivo } from "./arquivo-envio";
import { IconeArquivo, metaDoArquivo } from "./cartao-arquivo";
import css from "./estudio.module.css";

type Modo = "perguntar" | "explicar_de_volta";
type Gerar = "prova" | "cartoes" | "desafio" | "resumo";

type Props = {
  chatId: string | null;
  rascunho: string;
  setRascunho: (valor: string | ((atual: string) => string)) => void;
  imagem: ImagemAnexada | null;
  setImagem: (imagem: ImagemAnexada | null) => void;
  arquivo: ArquivoLido | null;
  setArquivo: (arquivo: ArquivoLido | null) => void;
  ocupado: boolean;
  bloqueado: boolean;
  temTutor: boolean;
  restantes: number;
  voz: Voz;
  podeVoz: boolean;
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

const TETO = 4000;

export function Compositor({ chatId, rascunho, setRascunho, imagem, setImagem, arquivo, setArquivo, ocupado, bloqueado, temTutor, restantes, voz, podeVoz, respondendoEm, irParaResposta, citacao, modelos, modelo, escolherModelo, tirarCitacao, enviar, gerar, abrirAba, parar }: Props) {
  const campo = useRef<HTMLTextAreaElement>(null);
  const seletorArquivo = useRef<HTMLInputElement>(null);
  const [modo, setModo] = useState<Modo>("perguntar");
  const [preparo, setPreparo] = useState<{ tipo: "imagem" | "arquivo"; chat: string | null } | null>(null);
  const preparando = preparo && preparo.chat === chatId ? preparo.tipo : null;
  const geracao = useRef(0);
  const chatAgora = useRef(chatId);
  useLayoutEffect(() => {
    chatAgora.current = chatId;
  }, [chatId]);
  const [erroAnexo, setErroAnexo] = useState("");
  const [aviso, setAviso] = useState<{ de: ImagemAnexada | ArquivoLido; texto: string } | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const semCota = restantes <= 0;
  const comImagem = Boolean(imagem) && modo === "perguntar";
  const comArquivo = Boolean(arquivo) && !imagem && modo === "perguntar";
  const aceitaAnexo = modo === "perguntar" && !bloqueado;
  const podeEnviar = (rascunho.trim().length > 0 || comImagem || comArquivo) && !preparando && !ocupado && !respondendoEm && !bloqueado && !semCota;
  const avisoAtual = aviso && (aviso.de === imagem || aviso.de === arquivo) ? aviso.texto : "";

  async function anexar(escolhido: File) {
    const vez = ++geracao.current;
    const chatDoInicio = chatId;
    const velho = () => vez !== geracao.current || chatAgora.current !== chatDoInicio;
    setErroAnexo("");
    setAviso(null);
    setPreparo({ tipo: ehImagem(escolhido) ? "imagem" : "arquivo", chat: chatDoInicio });
    try {
      const anexo = await prepararAnexo(escolhido);
      if (velho()) return;
      if (anexo.tipo === "imagem") {
        setImagem(anexo.imagem);
        setArquivo(null);
        if (anexo.aviso) setAviso({ de: anexo.imagem, texto: anexo.aviso });
      } else {
        setArquivo(anexo.arquivo);
        setImagem(null);
        if (anexo.aviso) setAviso({ de: anexo.arquivo, texto: anexo.aviso });
      }
      campo.current?.focus();
    } catch (falha) {
      if (velho()) return;
      setErroAnexo(falha instanceof ErroImagem || falha instanceof ErroArquivo ? falha.message : "Não consegui preparar esse arquivo.");
    } finally {
      if (vez === geracao.current) setPreparo(null);
    }
  }

  function tirarAnexo() {
    setImagem(null);
    setArquivo(null);
    setAviso(null);
  }

  useLayoutEffect(() => {
    const alvo = campo.current;
    if (!alvo) return;
    alvo.style.height = "auto";
    alvo.style.height = `${Math.min(alvo.scrollHeight, 200)}px`;
  }, [rascunho]);

  function mandar() {
    if (!podeEnviar) return;
    enviar(rascunho.trim(), modo);
    setModo("perguntar");
  }

  const placeholder = bloqueado
    ? "A Yoka está em manutenção. Volte em instantes."
    : semCota
      ? "Suas perguntas de hoje acabaram."
      : modo === "explicar_de_volta"
        ? "Explique com suas palavras o que entendeu. Eu comparo com o que vimos."
        : comImagem
          ? "O que você quer saber sobre a imagem? (opcional)"
          : comArquivo
            ? "O que você quer saber sobre o arquivo? (opcional)"
            : citacao
              ? "O que você quer saber sobre esse trecho?"
              : "Pergunte, anexe um arquivo, tire uma dúvida ou peça uma prova…";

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
        data-arrastando={arrastando}
        onDragOver={(evento) => {
          if (!aceitaAnexo || !evento.dataTransfer.types.includes("Files")) return;
          evento.preventDefault();
          if (preparando) {
            evento.dataTransfer.dropEffect = "none";
            return;
          }
          evento.dataTransfer.dropEffect = "copy";
          setArrastando(true);
        }}
        onDragLeave={(evento) => {
          if (!evento.currentTarget.contains(evento.relatedTarget as Node | null)) setArrastando(false);
        }}
        onDrop={(evento) => {
          if (!aceitaAnexo) return;
          const escolhido = primeiroArquivo(evento.dataTransfer.files);
          evento.preventDefault();
          setArrastando(false);
          if (preparando) return;
          if (escolhido) void anexar(escolhido);
        }}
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
        {(imagem || arquivo || preparando) && modo === "perguntar" ? (
          <div className={css.anexo}>
            {preparando ? (
              <span className={css.anexoCarregando} aria-hidden="true"><Loader2 size={18} className={css.girando} /></span>
            ) : imagem ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imagem.url} alt="Imagem anexada à pergunta" />
            ) : arquivo ? (
              <span className={css.arquivoIcone} data-tipo={arquivo.tipo} data-grande="true"><IconeArquivo tipo={arquivo.tipo} tamanho={22} /></span>
            ) : null}
            <span className={css.anexoTexto} role="status">
              <small>{preparando === "imagem" ? "Preparando a imagem…" : preparando ? "Lendo o arquivo…" : imagem ? "Imagem na pergunta" : "Arquivo na pergunta"}</small>
              {preparando ? null : imagem ? (
                "A Yoka lê o texto e as figuras dela."
              ) : arquivo ? (
                <>
                  <span className={css.anexoNome} title={arquivo.nome}>{arquivo.nome}</span>
                  <span className={css.anexoMeta}>{metaDoArquivo(arquivo)}{arquivo.cortado ? " · cortado" : ""}</span>
                </>
              ) : null}
              {!preparando && avisoAtual ? <span className={css.anexoAviso}>{avisoAtual}</span> : null}
            </span>
            {(imagem || arquivo) && !preparando ? (
              <button type="button" aria-label={imagem ? "Tirar a imagem da pergunta" : "Tirar o arquivo da pergunta"} onClick={tirarAnexo}>
                <X size={14} aria-hidden="true" />
              </button>
            ) : null}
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
          onPaste={(evento) => {
            const escolhido = aceitaAnexo ? primeiroArquivo(evento.clipboardData?.files) : null;
            if (!escolhido) return;
            evento.preventDefault();
            if (preparando) return;
            void anexar(escolhido);
          }}
          onKeyDown={(evento) => {
            if (evento.key !== "Enter" || evento.shiftKey || evento.nativeEvent.isComposing) return;
            if (window.matchMedia("(hover: none) and (pointer: coarse)").matches) return;
            evento.preventDefault();
            mandar();
          }}
        />
        <div className={css.compositorBase}>
          <span className={css.compositorDica}>
            {erroAnexo ? (
              <span className={css.erroAnexo} role="alert">{erroAnexo}</span>
            ) : voz.gravando ? (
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
          <input
            ref={seletorArquivo}
            type="file"
            accept={ACEITA_ANEXO}
            hidden
            onChange={(evento) => {
              const escolhido = evento.currentTarget.files?.[0] ?? null;
              evento.currentTarget.value = "";
              if (escolhido) void anexar(escolhido);
            }}
          />
          {modo === "perguntar" ? (
            <button
              type="button"
              className={css.botaoAnexo}
              aria-label="Anexar arquivo ou imagem"
              title="Anexar PDF, DOCX, texto, código ou imagem (também dá para colar ou arrastar)"
              disabled={!aceitaAnexo || Boolean(preparando)}
              onClick={() => {
                setErroAnexo("");
                seletorArquivo.current?.click();
              }}
            >
              <Paperclip size={18} aria-hidden="true" />
            </button>
          ) : null}
          {podeVoz ? (
            <button
              type="button"
              className={css.botaoMic}
              data-gravando={voz.gravando}
              aria-label={voz.gravando ? "Parar de gravar" : voz.transcrevendo ? "Cancelar a transcrição" : "Ditar pelo microfone"}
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
