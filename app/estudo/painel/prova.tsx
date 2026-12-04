"use client";

import { Award, Sparkles } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { FolhaProva } from "@/app/componentes/folha-prova";
import { Contador } from "@/app/ui/contador";
import type { ProvaPublica, Resposta } from "@/lib/tutor/types";
import type { PainelProps } from "../contrato";
import { Vazio, dataDe, useGerar } from "./comum";
import estilo from "./painel.module.css";

const umDecimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

function fracaoDa(prova: ProvaPublica): number | null {
  if (prova.score === null || !prova.items.length) return null;
  return Math.max(0, Math.min(1, prova.score / prova.items.length));
}

function mensagemDaNota(fracao: number): string {
  if (fracao >= 0.9) return "Domínio firme. Vale subir o nível.";
  if (fracao >= 0.7) return "Bom resultado. Revise as que escaparam.";
  if (fracao >= 0.5) return "No caminho. As explicações abaixo fecham as lacunas.";
  return "Ponto de partida. Leia o porquê de cada questão.";
}

// Anel que enche até a nota quando a correção chega.
export function SeloNota({ prova }: { prova: ProvaPublica }) {
  const fracao = fracaoDa(prova);
  if (fracao === null) return null;
  const nivel = fracao >= 0.7 ? "alto" : fracao >= 0.5 ? "medio" : "baixo";
  return (
    <div className={`${estilo.selo} y-entra-escala`} data-nivel={nivel}>
      <svg viewBox="0 0 80 80" className={estilo.seloAnel} aria-hidden="true">
        <circle cx="40" cy="40" r="34" pathLength={1} className={estilo.seloTrilho} />
        <circle cx="40" cy="40" r="34" pathLength={1} className={estilo.seloArco} style={{ "--fracao": fracao } as CSSProperties} />
      </svg>
      <div className={estilo.seloMiolo}>
        <span className={estilo.seloValor}>
          <Contador valor={(prova.score ?? 0)} formatar={(n) => umDecimal.format(Math.round(n * 10) / 10)} />
        </span>
        <span className={estilo.seloTotal}>de {prova.items.length}</span>
      </div>
      <div className={estilo.seloTexto}>
        <strong><Award size={15} aria-hidden="true" /> {Math.round(fracao * 100)}% de acerto</strong>
        <span>{mensagemDaNota(fracao)}</span>
      </div>
    </div>
  );
}

export function AbaProva({ chat, ocupado, executar, atividade }: Pick<PainelProps, "chat" | "ocupado" | "executar" | "atividade">) {
  const { gerando, gerar } = useGerar(executar);
  // null = sempre a prova mais recente. Escolher uma antiga fixa nela até gerar outra.
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const prova = chat.provas.find((item) => item.id === escolhida) ?? chat.provas.at(-1);
  const corrigindo = gerando === "tentativa";

  async function novaProva() {
    setErro("");
    const ok = await gerar({ type: "prova" });
    if (ok) setEscolhida(null);
  }

  async function entregar(respostas: Resposta[]) {
    setErro("");
    // A entrega roda como turno do tutor: a correção chega pelo chat e atualiza a prova.
    const ok = await gerar({ type: "tentativa", answers: respostas });
    if (!ok) setErro("A correção não terminou.");
  }

  if (!prova) {
    return (
      <Vazio
        ferramenta="prova"
        titulo="Nenhuma prova neste chat"
        acao={
          <button type="button" className="y-btn y-btn--primario" onClick={() => void novaProva()} disabled={ocupado || chat.messages.length === 0} data-carregando={gerando === "prova"}>
            <Sparkles size={16} aria-hidden="true" /> Gerar prova
          </button>
        }
      >
        {chat.messages.length === 0
          ? "Estude algo no chat primeiro. A prova usa só o que foi explicado."
          : "De 4 a 8 questões só com o que este chat já cobriu, em papel de verdade."}
      </Vazio>
    );
  }

  const ordenadas = chat.provas.slice().reverse();

  return (
    <div className={estilo.prova}>
      {chat.provas.length > 1 ? (
        <div className={estilo.provas} role="radiogroup" aria-label="Provas deste chat">
          {ordenadas.map((item, indice) => {
            const fracao = fracaoDa(item);
            const ativa = item.id === prova.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={ativa}
                className={`${estilo.provaChip} y-entra-lado`}
                style={{ "--i": indice } as CSSProperties}
                onClick={() => setEscolhida(item.id)}
              >
                <span>{chat.provas.length - indice}ª</span>
                <small>{dataDe(item.createdAt)}</small>
                <em data-aberta={fracao === null}>{fracao === null ? "aberta" : `${Math.round(fracao * 100)}%`}</em>
              </button>
            );
          })}
        </div>
      ) : null}

      {prova.resultados ? <SeloNota key={`selo-${prova.id}`} prova={prova} /> : null}

      <div className={estilo.folhaMoldura}>
        <FolhaProva
          key={prova.id}
          chatId={chat.id}
          prova={prova}
          desenhos={chat.desenhos}
          materia={chat.memory.subject}
          ocupado={ocupado}
          corrigindo={corrigindo}
          erro={erro}
          onEntregar={(respostas) => void entregar(respostas)}
          onNovaProva={() => void novaProva()}
          movimento={atividade.movimento}
        />
      </div>

      {!prova.resultados ? null : (
        <div className={estilo.acoes}>
          <button type="button" className="y-btn y-btn--suave" onClick={() => void novaProva()} disabled={ocupado} data-carregando={gerando === "prova"}>
            <Sparkles size={16} aria-hidden="true" /> Gerar outra prova
          </button>
        </div>
      )}
    </div>
  );
}
