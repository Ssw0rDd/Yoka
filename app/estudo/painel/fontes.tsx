"use client";

import { ExternalLink, Search } from "lucide-react";
import { useMemo, useState, type CSSProperties } from "react";
import type { ChatPublico } from "@/lib/diario/diario";
import { citacoesDaAula, dominio, urlDaImagem, type Citacao } from "@/lib/fonte/citacao";
import type { Fonte, Imagem } from "@/lib/tutor/types";
import { Vazio } from "./comum";
import estilo from "./painel.module.css";

// Fontes únicas por URL, a mais recente primeiro, cada uma com a imagem da mesma página quando houver.
export function fontesDoChat(chat: ChatPublico): Citacao[] {
  const fontes = new Map<string, Fonte>();
  const imagens = new Map<string, Imagem>();
  for (const mensagem of chat.messages) {
    for (const fonte of mensagem.turn?.sources ?? []) {
      // Apaga e põe de novo para a URL ir para o fim do Map (ordem de inserção); o reverse depois a traz para o topo.
      fontes.delete(fonte.url);
      fontes.set(fonte.url, fonte);
    }
    for (const imagem of mensagem.turn?.images ?? []) imagens.set(imagem.url, imagem);
  }
  return citacoesDaAula([...fontes.values()].reverse(), [...imagens.values()]);
}

function semAcento(texto: string) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function AbaFontes({ chat }: { chat: ChatPublico }) {
  const citacoes = useMemo(() => fontesDoChat(chat), [chat]);
  const [busca, setBusca] = useState("");
  const termo = semAcento(busca.trim());
  const filtradas = termo
    ? citacoes.filter(({ fonte }) => semAcento(`${fonte.title} ${fonte.snippet} ${dominio(fonte.url)}`).includes(termo))
    : citacoes;

  if (!citacoes.length) {
    return (
      <Vazio ferramenta="fontes" titulo="Nenhuma fonte ainda">
        Quando o tutor consulta uma página para explicar, ela aparece aqui com o trecho usado.
      </Vazio>
    );
  }

  return (
    <div className={estilo.pilha}>
      <div className={estilo.fontesTopo}>
        <p className={estilo.contagem}>
          <strong>{citacoes.length}</strong> {citacoes.length === 1 ? "fonte consultada" : "fontes consultadas"}
        </p>
        {citacoes.length > 4 ? (
          <label className={estilo.busca}>
            <Search size={15} aria-hidden="true" />
            <span className="sr-only">Filtrar fontes</span>
            <input type="search" value={busca} onChange={(evento) => setBusca(evento.target.value)} placeholder="Filtrar fontes" />
          </label>
        ) : null}
      </div>
      {filtradas.length === 0 ? <p className={estilo.mudo}>Nenhuma fonte com esse termo.</p> : null}
      <ul className={estilo.fontes}>
        {filtradas.map(({ fonte, imagem }, indice) => (
          <li key={fonte.url} className={`${estilo.fonte} y-entra`} style={{ "--i": Math.min(indice, 10) } as CSSProperties}>
            {imagem ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className={estilo.fonteImagem} src={urlDaImagem(imagem.url)} alt={imagem.title || fonte.title} loading="lazy" referrerPolicy="no-referrer" />
            ) : null}
            <div className={estilo.fonteCorpo}>
              <span className={estilo.fonteDominio}>{dominio(fonte.url)}</span>
              <a className={estilo.fonteTitulo} href={fonte.url} target="_blank" rel="noopener noreferrer">
                {fonte.title || dominio(fonte.url)}
                <ExternalLink size={13} aria-hidden="true" />
                <span className="sr-only">(abre em outra aba)</span>
              </a>
              {fonte.snippet ? <blockquote className={estilo.fonteTrecho}>“{fonte.snippet}”</blockquote> : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
