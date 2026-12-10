"use client";

import type { CSSProperties } from "react";
import { MATERIAS, ehMateria } from "@/lib/vestibular/catalogo";
import { prefereMenosMovimento } from "../../ui/movimento";
import css from "./preparo.module.css";

export type { AbaPreparo } from "./abas";

export function rolarPreparoAoTopo() {
  document.querySelector("[data-rolo-preparo]")?.scrollTo({ top: 0, behavior: prefereMenosMovimento() ? "auto" : "smooth" });
}

export function Carregando() {
  return (
    <p className={css.vazio} role="status">
      <span className="y-girador" aria-hidden="true" style={{ display: "inline-block", verticalAlign: "middle" }} />
      <span className="sr-only">Carregando…</span>
    </p>
  );
}

export function ErroCarregando({ texto, tentar }: { texto: string; tentar: () => void }) {
  return (
    <p className={css.vazio} role="alert">
      {texto} <button type="button" className={css.cartaoAcao} onClick={tentar}>Tentar de novo</button>
    </p>
  );
}

export function dataCurta(dia: string): string {
  const [a, m, d] = dia.split("-");
  return `${d}/${m}/${a}`;
}

const nomeDoDia = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
export function primeiraMaiuscula(texto: string): string {
  return texto.charAt(0).toLocaleUpperCase("pt-BR") + texto.slice(1);
}

export function diaPorExtenso(dia: string): string {
  return primeiraMaiuscula(nomeDoDia.format(new Date(`${dia}T12:00:00Z`)));
}

export function nomeDaMateria(id: string): string {
  return ehMateria(id) ? MATERIAS[id].nome : id || "Geral";
}

export function corDaMateria(id: string): string {
  return ehMateria(id) ? MATERIAS[id].cor : "var(--t3)";
}

export function textoDias(dias: number | null): string {
  if (dias === null) return "sem data";
  if (dias === 0) return "é hoje";
  if (dias === 1) return "amanhã";
  if (dias < 0) return "já passou";
  return `${dias} dias`;
}

export function Contagem({ dias }: { dias: number | null }) {
  return (
    <span className={css.contagem} data-perto={dias !== null && dias >= 0 && dias <= 30} data-passou={dias !== null && dias < 0}>
      {dias !== null && dias > 1 ? `faltam ${dias} dias` : textoDias(dias)}
    </span>
  );
}

export function Barra({ pct, cor }: { pct: number; cor?: string }) {
  return (
    <span className={css.barra} role="presentation">
      <span style={{ "--p": Math.max(0, Math.min(100, pct)), "--cor": cor ?? "var(--roxo)" } as CSSProperties} />
    </span>
  );
}

export function Anel({ pct, valor, legenda }: { pct: number; valor: string; legenda: string }) {
  const raio = 51;
  const volta = 2 * Math.PI * raio;
  return (
    <div className={css.anel} role="img" aria-label={`${valor} ${legenda}`}>
      <svg viewBox="0 0 112 112" aria-hidden="true">
        <circle cx="56" cy="56" r={raio} />
        <circle cx="56" cy="56" r={raio} strokeDasharray={volta} strokeDashoffset={volta * (1 - Math.max(0, Math.min(100, pct)) / 100)} />
      </svg>
      <strong>
        {valor}
        <small>{legenda}</small>
      </strong>
    </div>
  );
}

export function Ponto({ cor }: { cor: string }) {
  return <span className={css.ponto} style={{ "--cor": cor } as CSSProperties} aria-hidden="true" />;
}
