"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { esperaDaPausa, verificacaoPendente } from "@/lib/identidade/pausa";
import { apagarRascunhos } from "./componentes/rascunho-prova";
import { sair } from "./entrar/acoes";

const TETO = 60_000;
const CHAVE = "yoka-pausa-verificada";

function prazosVerificados(): string[] {
  try {
    const bruto = JSON.parse(sessionStorage.getItem(CHAVE) ?? "[]") as unknown;
    return Array.isArray(bruto) ? bruto.filter((item): item is string => typeof item === "string").slice(-8) : [];
  } catch {
    return [];
  }
}

function marcarVerificado(ate: string) {
  const proximos = [...prazosVerificados().filter((item) => item !== ate), ate].slice(-8);
  sessionStorage.setItem(CHAVE, JSON.stringify(proximos));
}

export function VoltaDaPausa({ ate }: { ate: string | null }) {
  const router = useRouter();
  const [agora, setAgora] = useState(() => Date.now());
  const pedido = useRef<string | null>(null);

  useEffect(() => {
    const espera = esperaDaPausa(ate, agora);
    if (espera === null) return;
    if (espera === 0) {
      const pendente = verificacaoPendente(ate, agora, prazosVerificados());
      if (!pendente || pedido.current === pendente) return;
      pedido.current = pendente;
      try { marcarVerificado(pendente); } catch { }
      router.refresh();
      return;
    }
    const timer = window.setTimeout(() => setAgora(Date.now()), Math.min(espera, TETO));
    return () => window.clearTimeout(timer);
  }, [ate, agora, router]);

  return null;
}

export function VerificarPausa() {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [conferiu, setConferiu] = useState(false);
  return (
    <>
      <button
        type="button"
        className="y-btn y-btn--primario"
        disabled={pendente}
        aria-busy={pendente}
        onClick={() => {
          setConferiu(true);
          iniciar(() => router.refresh());
        }}
      >
        {pendente ? "Verificando…" : "Ver se já liberou"}
      </button>
      <p role="status" aria-live="polite" style={{ flexBasis: "100%", order: 1 }}>
        {conferiu && !pendente ? "Ainda em pausa." : ""}
      </p>
    </>
  );
}

export function SairDaPausa() {
  return (
    <form action={sair} onSubmit={() => apagarRascunhos()}>
      <button type="submit" className="y-btn y-btn--fantasma">
        <LogOut size={16} aria-hidden="true" /> Sair
      </button>
    </form>
  );
}
