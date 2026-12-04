"use client";

import { CircleAlert } from "lucide-react";
import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Ladrilho, type Ferramenta } from "@/app/ui/ferramentas";
import type { Entrada } from "@/lib/tutor/types";
import estilo from "./painel.module.css";

export function Vazio({
  ferramenta,
  titulo,
  children,
  acao,
}: {
  ferramenta: Ferramenta;
  titulo: string;
  children?: ReactNode;
  acao?: ReactNode;
}) {
  return (
    <div className={`y-vazio ${estilo.vazio}`}>
      <span className="y-vazio-icone" aria-hidden="true">
        <Ladrilho ferramenta={ferramenta} tamanho={40} />
      </span>
      <h3>{titulo}</h3>
      {children ? <div className={estilo.vazioTexto}>{children}</div> : null}
      {acao ? <div className={estilo.vazioAcao}>{acao}</div> : null}
    </div>
  );
}

export function Secao({ titulo, children, extra, i = 0 }: { titulo: ReactNode; children: ReactNode; extra?: ReactNode; i?: number }) {
  return (
    <section className={`${estilo.secao} y-entra`} style={{ "--i": i } as CSSProperties}>
      <header className={estilo.secaoTopo}>
        <h3>{titulo}</h3>
        {extra}
      </header>
      {children}
    </section>
  );
}

export function Erro({ texto }: { texto: string }) {
  if (!texto) return null;
  return (
    <p className="y-alerta" data-nivel="erro" role="alert">
      <CircleAlert size={16} aria-hidden="true" />
      <span>{texto}</span>
    </p>
  );
}

// Roda um turno do estúdio marcando só o botão que pediu.
export function useGerar(executar: (input: Entrada) => Promise<boolean>) {
  const [gerando, setGerando] = useState<string | null>(null);
  const gerar = useCallback(async (input: Entrada) => {
    setGerando(input.type);
    try {
      return await executar(input);
    } finally {
      setGerando(null);
    }
  }, [executar]);
  return { gerando, gerar };
}

// Relógio de parede que anda a cada 30 s. Nunca lê Date.now() no render.
export function useAgora(passo = 30_000): [number, () => void] {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setAgora(Date.now()), passo);
    return () => window.clearInterval(id);
  }, [passo]);
  const tocar = useCallback(() => setAgora(Date.now()), []);
  return [agora, tocar];
}

const dataCurta = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" });
const dataHora = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

export function dataDe(iso: string | null | undefined, comHora = false): string {
  const instante = Date.parse(iso ?? "");
  if (!Number.isFinite(instante)) return "";
  return (comHora ? dataHora : dataCurta).format(new Date(instante));
}

// Texto relativo para a próxima revisão: "em instantes" (menos de 1h), "amanhã", "em 3 dias" ou a data.
export function quandoVolta(iso: string, agora: number): string {
  const instante = Date.parse(iso);
  if (!Number.isFinite(instante)) return "";
  const dias = Math.round((instante - agora) / 86_400_000);
  if (instante - agora < 3_600_000) return "em instantes";
  if (dias <= 0) return "ainda hoje";
  if (dias === 1) return "amanhã";
  if (dias < 7) return `em ${dias} dias`;
  return `em ${dataDe(iso)}`;
}

export function espera(ms: number) {
  return new Promise<void>((resolver) => window.setTimeout(resolver, ms));
}
