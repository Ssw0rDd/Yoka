"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { esperaDaPausa, verificacaoPendente } from "@/lib/identidade/pausa";

// setTimeout longo demais estoura ou atrasa com a aba dormindo; acorda no máximo a cada minuto e recalcula.
const TETO = 60_000;
// Prazos que já dispararam um refresh nesta aba, para não entrar em loop se o servidor ainda mantiver o bloqueio.
const CHAVE = "yoka-pausa-verificada";

// Guarda só os últimos 8 prazos; sessionStorage pode estar cheio ou bloqueado, daí o try.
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

// Espera o fim da pausa e pede ao servidor a página de novo, uma vez por prazo.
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
      try { marcarVerificado(pendente); } catch { /* A memória da aba recusou. O ref segura esta montagem. */ }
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
  return (
    <button type="button" className="secundario" onClick={() => router.refresh()}>
      Ver se já liberou
    </button>
  );
}
