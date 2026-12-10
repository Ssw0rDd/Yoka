"use client";

import { Brain } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { avisoDeDemora, fraseDoBalao, type AtividadeVisual, type MensagensEspera } from "@/lib/tutor/presenca";
import type { Entrada, Etapa } from "@/lib/tutor/types";
import { IconeYoka } from "../componentes/marca";
import css from "./pensamento.module.css";

export type EtapaVista = { id: string; detalhe?: string; em?: number };
export type Pensamento = { segundos: number; etapas: EtapaVista[]; fim?: number };

const CURTO: Record<string, string> = {
  entender: "Entendeu o pedido",
  buscar: "Buscou fontes",
  escrever: "Escreveu a explicação",
  desenhar: "Desenhou o exemplo",
  revisar: "Conferiu a resposta",
};

export function etapasValidas(etapas: EtapaVista[]): EtapaVista[] {
  return etapas.filter((etapa) => CURTO[etapa.id]);
}

export function duracaoDaEtapa(inicio?: number, fim?: number): string {
  if (inicio === undefined || fim === undefined || !Number.isFinite(fim - inicio) || fim < inicio) return "";
  const ms = fim - inicio;
  return ms < 1000 ? "menos de 1s" : `${Math.round(ms / 1000)}s`;
}

function Letreiro({ texto }: { texto: string }) {
  const [atual, setAtual] = useState(texto);
  const [saindo, setSaindo] = useState("");
  if (texto !== atual) {
    setSaindo(atual);
    setAtual(texto);
  }
  return (
    <span className={css.letreiro}>
      {saindo ? (
        <span key={`sai-${saindo}`} className={css.sai} aria-hidden="true" onAnimationEnd={() => setSaindo("")}>
          {saindo}
        </span>
      ) : null}
      <span key={atual} className={css.entra}>{atual}</span>
    </span>
  );
}

function Indicador({ indicador }: { indicador: AtividadeVisual["indicador"] }) {
  const partes = indicador === "pontos" ? 3 : 4;
  return (
    <span className={css.indicador} data-tipo={indicador} aria-hidden="true">
      {Array.from({ length: partes }, (_, indice) => <i key={indice} style={{ "--i": indice } as CSSProperties} />)}
    </span>
  );
}

function Linha({ etapas, fim }: { etapas: EtapaVista[]; fim?: number }) {
  return (
    <ol className={css.etapas}>
      {etapas.map((etapa, indice) => {
        const levou = duracaoDaEtapa(etapa.em, etapas[indice + 1]?.em ?? fim);
        return (
          <li key={`${etapa.id}-${indice}`} className={css.etapa} style={{ "--i": indice } as CSSProperties}>
            <span className={css.marca} aria-hidden="true">
              <svg viewBox="0 0 16 16" className={css.check}>
                <path d="M4 8.4 6.8 11 12 5.4" />
              </svg>
            </span>
            <span className={css.nome}>{CURTO[etapa.id]}</span>
            {etapa.detalhe ? <span className={css.detalhe}>{etapa.detalhe}</span> : null}
            {levou ? <span className={css.duracao}>{levou}</span> : null}
          </li>
        );
      })}
    </ol>
  );
}

export function Pensando({
  desde,
  tipo,
  atividade,
  mensagens,
  etapas,
}: {
  desde: number;
  tipo: Entrada["type"];
  atividade: AtividadeVisual;
  mensagens: MensagensEspera;
  etapas: EtapaVista[];
}) {
  const [agora, setAgora] = useState(() => Math.max(desde, Date.now()));
  useEffect(() => {
    const timer = window.setInterval(() => setAgora(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const vistas = etapasValidas(etapas);
  const atual = vistas.at(-1);
  const feitas = vistas.slice(0, -1);
  const segundos = Math.max(0, Math.floor((agora - desde) / 1000));
  const parado = Math.max(0, Math.floor((agora - (atual?.em ?? desde)) / 1000));
  const frase = fraseDoBalao(tipo, 0, mensagens, atual ? ({ id: atual.id } as Etapa) : null);
  const demora = avisoDeDemora(tipo, parado, segundos);
  return (
    <div className={css.pensando} data-movimento={atividade.movimento} aria-busy="true">
      <div className={css.topo}>
        <span className={css.mascote} aria-hidden="true">
          <IconeYoka tamanho={30} animacao="pensando" />
        </span>
        <div className={css.falas} role="status">
          <Letreiro texto={frase} />
          {atual?.detalhe ? <span className={css.agora}>{atual.detalhe}</span> : null}
          {demora ? <span key={demora} className={css.demora}>{demora}</span> : null}
        </div>
        <Indicador indicador={atividade.indicador} />
        <span className={css.tempo} role="timer" aria-label={`${segundos} segundos`}>{segundos}s</span>
      </div>
      {feitas.length > 0 ? <Linha etapas={feitas} fim={atual?.em} /> : null}
      <p className={css.dica}>
        <span className="y-kbd">Esc</span> para parar
      </p>
    </div>
  );
}

export function BotaoPensou({
  pensamento,
  aberto,
  controla,
  alternar,
  className,
}: {
  pensamento: Pensamento;
  aberto: boolean;
  controla: string;
  alternar: () => void;
  className?: string;
}) {
  if (etapasValidas(pensamento.etapas).length === 0) return null;
  const tempo = pensamento.segundos < 1 ? "menos de 1s" : `${pensamento.segundos}s`;
  return (
    <button
      type="button"
      className={className ? `${css.pensou} ${className}` : css.pensou}
      aria-expanded={aberto}
      aria-controls={controla}
      title={aberto ? "Esconder as etapas" : "Ver as etapas"}
      onClick={alternar}
    >
      <Brain size={14} aria-hidden="true" />
      Pensou {tempo}
    </button>
  );
}

export function EtapasPensadas({ id, pensamento, aberto }: { id: string; pensamento: Pensamento; aberto: boolean }) {
  const etapas = etapasValidas(pensamento.etapas);
  if (etapas.length === 0) return null;
  return (
    <div id={id} className={css.resumoCorpo} hidden={!aberto}>
      {aberto ? <Linha etapas={etapas} fim={pensamento.fim} /> : null}
    </div>
  );
}
