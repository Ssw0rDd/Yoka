"use client";

import { X } from "lucide-react";
import type { CSSProperties, KeyboardEvent } from "react";
import { FERRAMENTAS, type Ferramenta } from "@/app/ui/ferramentas";
import { IconeEstudo } from "@/app/ui/icones-estudo";
import { paraRevisar } from "@/lib/cartoes/revisao";
import type { ChatPublico } from "@/lib/diario/diario";
import type { PainelProps } from "../contrato";
import { AbaCartoes } from "./cartoes";
import { AbaDesafio } from "./desafio";
import { useAgora } from "./comum";
import { AbaFontes } from "./fontes";
import { AbaMapa } from "./mapa";
import { AbaProgresso } from "./progresso";
import { AbaProva } from "./prova";
import { AbaResumo } from "./resumo";
import estilo from "./painel.module.css";

// Pendências discretas no ladrilho: cartões vencidos e provas sem entrega.
export function contadoresDoPainel(chat: ChatPublico, agora: number): Partial<Record<Ferramenta, number>> {
  return {
    cartoes: paraRevisar(chat.cartoes, agora).length,
    prova: chat.provas.filter((prova) => !prova.resultados).length,
  };
}

// Teclado nas abas no padrão ARIA de tablist: setas giram em volta, Home/End vão às pontas, e o foco acompanha.
export function navegarAbas(evento: KeyboardEvent<HTMLDivElement>, atual: Ferramenta, escolher: (aba: Ferramenta) => void) {
  if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(evento.key)) return;
  const indice = FERRAMENTAS.findIndex((item) => item.id === atual);
  const total = FERRAMENTAS.length;
  const proximo = evento.key === "Home" ? 0
    : evento.key === "End" ? total - 1
    : (indice + (evento.key === "ArrowRight" ? 1 : -1) + total) % total;
  const destino = FERRAMENTAS[proximo]!;
  evento.preventDefault();
  escolher(destino.id);
  evento.currentTarget.querySelector<HTMLButtonElement>(`#aba-${destino.id}`)?.focus();
}

// Painel lateral com as ferramentas de estudo do chat. A key do conteúdo junta aba e chat: trocar qualquer
// um dos dois remonta a aba do zero, sem estado vazando de um chat para outro.
export function PainelEstudo(props: PainelProps) {
  const { chat, aba, mudarAba, fechar } = props;
  const [agora] = useAgora(60_000);
  const contadores = contadoresDoPainel(chat, agora);
  const indice = Math.max(0, FERRAMENTAS.findIndex((item) => item.id === aba));
  const atual = FERRAMENTAS[indice]!;

  return (
    <section
      className={estilo.painel}
      aria-label="Painel de estudo"
      style={{ "--aba": indice, "--abas": FERRAMENTAS.length, "--cor-aba": atual.cor } as CSSProperties}
      onKeyDown={(evento) => {
        if (evento.key === "Escape" && !evento.defaultPrevented && !(evento.target as HTMLElement).closest("dialog")) {
          fechar();
        }
      }}
    >
      <header className={estilo.topo}>
        <div className={estilo.titulo}>
          <span key={atual.id} className={`y-ladrilho ${estilo.tituloLadrilho}`} data-ferramenta={atual.id} aria-hidden="true">
            <IconeEstudo ferramenta={atual.id} tamanho={18} ativo />
          </span>
          <div key={`t-${atual.id}`} className={estilo.tituloTexto}>
            <h2>{atual.nome}</h2>
            <p>{atual.descricao}</p>
          </div>
          <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Fechar o painel" title="Fechar (Esc)" onClick={fechar}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className={estilo.abas} role="tablist" aria-label="Ferramentas de estudo" onKeyDown={(evento) => navegarAbas(evento, aba, mudarAba)}>
          <span className={estilo.indicador} aria-hidden="true" />
          {FERRAMENTAS.map((item) => {
            const ativa = item.id === aba;
            const contador = contadores[item.id] ?? 0;
            return (
              <button
                key={item.id}
                id={`aba-${item.id}`}
                type="button"
                role="tab"
                aria-selected={ativa}
                aria-controls="painel-estudo-conteudo"
                tabIndex={ativa ? 0 : -1}
                title={item.nome}
                className={estilo.aba}
                data-ferramenta={item.id}
                style={{ "--cor": item.cor } as CSSProperties}
                onClick={() => mudarAba(item.id)}
              >
                <span className={estilo.abaIcone} aria-hidden="true">
                  <IconeEstudo key={ativa ? "ativa" : "parada"} ferramenta={item.id} tamanho={18} ativo={ativa} />
                  {contador > 0 ? <span className={estilo.abaContador}>{contador > 9 ? "9+" : contador}</span> : null}
                </span>
                <span className={estilo.abaNome}>{item.nome}</span>
                {contador > 0 ? <span className="sr-only">, {contador} pendente{contador > 1 ? "s" : ""}</span> : null}
              </button>
            );
          })}
        </div>
      </header>

      <div
        key={`${aba}-${chat.id}`}
        id="painel-estudo-conteudo"
        role="tabpanel"
        aria-labelledby={`aba-${aba}`}
        className={estilo.conteudo}
        data-aba={aba}
      >
        {aba === "resumo" ? <AbaResumo {...props} /> : null}
        {aba === "fontes" ? <AbaFontes chat={chat} /> : null}
        {aba === "mapa" ? <AbaMapa {...props} /> : null}
        {aba === "prova" ? <AbaProva {...props} /> : null}
        {aba === "cartoes" ? <AbaCartoes {...props} /> : null}
        {aba === "progresso" ? <AbaProgresso {...props} /> : null}
        {aba === "desafio" ? <AbaDesafio {...props} /> : null}
      </div>
    </section>
  );
}
