"use client";

import { Check, Copy, Highlighter, MessageSquareQuote, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useState, type RefObject } from "react";
import { gravarMarcas, intervaloDoTexto, lerMarcas, normalizarTrecho, type Marca } from "./marcas";
import css from "./selecao.module.css";

type Escolha = { texto: string; mensagemId: string; x: number; y: number; embaixo: boolean };

type Props = {
  raiz: RefObject<HTMLElement | null>;
  chatId: string | null;
  versao: number;
  perguntar: (trecho: string) => void;
  simplificar: (trecho: string) => void;
  ocupado: boolean;
};

const NOME_DESTAQUE = "yoka-marcado";

function suportaDestaque() {
  return typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";
}

function escolhaAtual(raiz: HTMLElement): Escolha | null {
  const selecao = window.getSelection();
  if (!selecao || selecao.isCollapsed || selecao.rangeCount === 0) return null;
  const intervalo = selecao.getRangeAt(0);
  const texto = normalizarTrecho(selecao.toString());
  if (texto.length < 2) return null;
  const elemento = (no: Node) => (no.nodeType === Node.ELEMENT_NODE ? (no as Element) : no.parentElement);
  const inicio = elemento(intervalo.startContainer)?.closest<HTMLElement>("[data-mensagem] [data-leitura]");
  const fim = elemento(intervalo.endContainer)?.closest<HTMLElement>("[data-mensagem] [data-leitura]");
  if (!inicio || inicio !== fim || !raiz.contains(inicio)) return null;
  const mensagemId = inicio.closest<HTMLElement>("[data-mensagem]")?.dataset.mensagem;
  if (!mensagemId) return null;
  const caixa = intervalo.getBoundingClientRect();
  const embaixo = caixa.top < 90;
  return {
    texto,
    mensagemId,
    x: Math.min(Math.max(caixa.left + caixa.width / 2, 150), window.innerWidth - 150),
    y: embaixo ? caixa.bottom + 10 : caixa.top - 10,
    embaixo,
  };
}

export function BarraSelecao({ raiz, chatId, versao, perguntar, simplificar, ocupado }: Props) {
  const [escolha, setEscolha] = useState<Escolha | null>(null);
  const [marcas, setMarcas] = useState<Marca[]>([]);
  const [copiou, setCopiou] = useState(false);

  useEffect(() => {
    const quadro = window.requestAnimationFrame(() => setMarcas(chatId ? lerMarcas(chatId) : []));
    return () => window.cancelAnimationFrame(quadro);
  }, [chatId]);

  useEffect(() => {
    if (!suportaDestaque()) return;
    const elemento = raiz.current;
    const quadro = window.requestAnimationFrame(() => {
      const intervalos: Range[] = [];
      for (const marca of marcas) {
        const alvo = elemento?.querySelector(`[data-mensagem="${CSS.escape(marca.mensagemId)}"] [data-leitura]`);
        const intervalo = alvo ? intervaloDoTexto(alvo, marca.texto) : null;
        if (intervalo) intervalos.push(intervalo);
      }
      CSS.highlights.set(NOME_DESTAQUE, new Highlight(...intervalos));
    });
    return () => window.cancelAnimationFrame(quadro);
  }, [marcas, versao, raiz]);

  useEffect(() => () => {
    if (suportaDestaque()) CSS.highlights.delete(NOME_DESTAQUE);
  }, []);

  useEffect(() => {
    const elemento = raiz.current;
    if (!elemento) return;
    let espera = 0;
    const olhar = () => {
      window.clearTimeout(espera);
      espera = window.setTimeout(() => {
        setEscolha(escolhaAtual(elemento));
        setCopiou(false);
      }, 120);
    };
    const sumir = () => setEscolha(null);
    document.addEventListener("selectionchange", olhar);
    elemento.addEventListener("scroll", sumir, { passive: true });
    return () => {
      window.clearTimeout(espera);
      document.removeEventListener("selectionchange", olhar);
      elemento.removeEventListener("scroll", sumir);
    };
  }, [raiz]);

  const visivel = escolha !== null;
  useEffect(() => {
    if (!visivel) return;
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape" || evento.defaultPrevented || document.querySelector("dialog[open]")) return;
      evento.preventDefault();
      setEscolha(null);
    };
    document.addEventListener("keydown", tecla, true);
    return () => document.removeEventListener("keydown", tecla, true);
  }, [visivel]);

  const limpar = useCallback(() => {
    window.getSelection()?.removeAllRanges();
    setEscolha(null);
  }, []);

  if (!escolha) return null;
  const jaMarcado = marcas.some((marca) => marca.mensagemId === escolha.mensagemId && (marca.texto.includes(escolha.texto) || escolha.texto.includes(marca.texto)));
  const podeMarcar = Boolean(chatId) && suportaDestaque();

  function alternarMarca() {
    if (!chatId || !escolha) return;
    const proximas = jaMarcado
      ? marcas.filter((marca) => !(marca.mensagemId === escolha.mensagemId && (marca.texto.includes(escolha.texto) || escolha.texto.includes(marca.texto))))
      : [...marcas, { mensagemId: escolha.mensagemId, texto: escolha.texto }];
    setMarcas(proximas);
    gravarMarcas(chatId, proximas);
    limpar();
  }

  return (
    <div
      className={css.barra}
      data-embaixo={escolha.embaixo}
      style={{ left: escolha.x, top: escolha.y }}
      role="toolbar"
      aria-label="Ações com o trecho selecionado"
      onPointerDown={(evento) => evento.preventDefault()}
    >
      <button type="button" className={css.botao} disabled={ocupado} onClick={() => { perguntar(escolha.texto); limpar(); }}>
        <MessageSquareQuote size={15} aria-hidden="true" /> Perguntar
      </button>
      <button type="button" className={css.botao} disabled={ocupado} onClick={() => { simplificar(escolha.texto); limpar(); }}>
        <Sparkles size={15} aria-hidden="true" /> Mais simples
      </button>
      {podeMarcar ? (
        <button type="button" className={css.botao} data-ativo={jaMarcado} onClick={alternarMarca}>
          <Highlighter size={15} aria-hidden="true" /> {jaMarcado ? "Desmarcar" : "Marcar"}
        </button>
      ) : null}
      <span className={css.divisor} aria-hidden="true" />
      <button
        type="button"
        className={css.icone}
        aria-label={copiou ? "Copiado" : "Copiar trecho"}
        title="Copiar"
        onClick={() => void navigator.clipboard?.writeText(escolha.texto).then(() => setCopiou(true))}
      >
        {copiou ? <Check size={15} className="y-anim-pop" aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
      </button>
      <button type="button" className={css.icone} aria-label="Fechar" title="Fechar" onClick={limpar}>
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}
