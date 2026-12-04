"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useState, type CSSProperties } from "react";
import { fraseDoBalao, type AtividadeVisual, type MensagensEspera } from "@/lib/tutor/presenca";
import type { Entrada } from "@/lib/tutor/types";
import { IconeYoka } from "../componentes/marca";
import css from "./pensamento.module.css";

// Etapa que o servidor anuncia enquanto o turno anda. Igual em forma ao tipo Etapa de lib/tutor/types.
export type EtapaVista = { id: string; detalhe?: string };
// O que fica guardado depois da resposta: quanto tempo levou e por onde passou.
export type Pensamento = { segundos: number; etapas: EtapaVista[] };

const ROTULO: Record<string, string> = {
  entender: "Entendendo o seu pedido",
  buscar: "Procurando boas fontes",
  escrever: "Montando a explicação",
  desenhar: "Desenhando o exemplo",
  revisar: "Conferindo tudo",
};
const CURTO: Record<string, string> = {
  entender: "Entendeu o pedido",
  buscar: "Buscou fontes",
  escrever: "Escreveu a explicação",
  desenhar: "Desenhou o exemplo",
  revisar: "Conferiu a resposta",
};

// Etapa com id desconhecido (servidor mais novo que o cliente) some em vez de aparecer sem rótulo.
export function etapasValidas(etapas: EtapaVista[]): EtapaVista[] {
  return etapas.filter((etapa) => ROTULO[etapa.id]);
}

// Texto em onda: cada letra sobe um pouco, uma depois da outra. Leitor de tela ouve a frase inteira.
function Onda({ texto }: { texto: string }) {
  return (
    <span className={css.onda} aria-label={texto}>
      {Array.from(texto).map((letra, indice) => (
        <span key={indice} aria-hidden="true" style={{ "--i": indice } as CSSProperties}>
          {letra === " " ? " " : letra}
        </span>
      ))}
    </span>
  );
}

// Com o turno ativo, a última etapa é a que está rodando; as anteriores já aparecem como feitas.
function Linha({ etapas, ativa }: { etapas: EtapaVista[]; ativa: boolean }) {
  return (
    <ol className={css.etapas}>
      {etapas.map((etapa, indice) => {
        const feita = !ativa || indice < etapas.length - 1;
        return (
          <li key={`${etapa.id}-${indice}`} className={css.etapa} data-feita={feita} style={{ "--i": indice } as CSSProperties}>
            <span className={css.marca} aria-hidden="true">
              {feita ? (
                <svg viewBox="0 0 16 16" className={css.check}>
                  <path d="M4 8.4 6.8 11 12 5.4" />
                </svg>
              ) : (
                <i />
              )}
            </span>
            <span className={css.nome}>{feita ? CURTO[etapa.id] : ROTULO[etapa.id]}</span>
            {etapa.detalhe ? <span className={css.detalhe}>{etapa.detalhe}</span> : null}
            <span className="sr-only">{feita ? "feito" : "em andamento"}</span>
          </li>
        );
      })}
    </ol>
  );
}

// Balão de espera enquanto o turno roda. Sem etapa anunciada ainda, usa as frases de espera do admin.
export function Pensando({
  desde,
  tipo,
  texto,
  atividade,
  mensagens,
  etapas,
}: {
  desde: number;
  tipo: Entrada["type"];
  texto: string;
  atividade: AtividadeVisual;
  mensagens: MensagensEspera;
  etapas: EtapaVista[];
}) {
  const [segundos, setSegundos] = useState(0);
  // Conta a partir de "desde", não de quando montou: trocar de chat e voltar não zera o relógio.
  useEffect(() => {
    const timer = window.setInterval(() => setSegundos(Math.floor((Date.now() - desde) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [desde]);
  const vistas = etapasValidas(etapas);
  const atual = vistas.at(-1);
  const frase = atual ? ROTULO[atual.id]! : fraseDoBalao(tipo, segundos, texto, mensagens);
  return (
    <div className={css.pensando} data-movimento={atividade.movimento} aria-busy="true">
      <div className={css.topo}>
        <span className={css.mascote} aria-hidden="true">
          <IconeYoka tamanho={30} animacao="pensando" />
        </span>
        <span className={css.frase} key={frase} role="status">
          <Onda texto={frase} />
        </span>
        <span className={css.tempo} aria-label={`${segundos} segundos`}>{segundos}s</span>
      </div>
      {vistas.length > 0 ? <Linha etapas={vistas} ativa /> : null}
      <p className={css.dica}>
        <span className="y-kbd">Esc</span> para parar
      </p>
    </div>
  );
}

// Depois da resposta: "Pensou por 6s", que abre a linha do que foi feito.
export function ResumoPensamento({ pensamento }: { pensamento: Pensamento }) {
  const [aberto, setAberto] = useState(false);
  const id = useId();
  const etapas = etapasValidas(pensamento.etapas);
  if (etapas.length === 0) return null;
  const tempo = pensamento.segundos < 1 ? "menos de 1s" : `${pensamento.segundos}s`;
  return (
    <div className={css.resumo} data-aberto={aberto}>
      <button type="button" className={css.resumoBotao} aria-expanded={aberto} aria-controls={id} onClick={() => setAberto((valor) => !valor)}>
        <Check size={13} strokeWidth={3} aria-hidden="true" />
        Pensou por {tempo}
        <span className={css.resumoConta}>· {etapas.length} {etapas.length === 1 ? "etapa" : "etapas"}</span>
        <ChevronDown size={14} aria-hidden="true" className={css.seta} />
      </button>
      <div id={id} className={css.resumoCorpo} hidden={!aberto}>
        <Linha etapas={etapas} ativa={false} />
      </div>
    </div>
  );
}
