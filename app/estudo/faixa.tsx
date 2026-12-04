"use client";

import { Info, Megaphone, TriangleAlert, X } from "lucide-react";
import { useCallback, useSyncExternalStore } from "react";
import { rotuloDispensa, rotuloDoNivel } from "@/lib/admin/nivel";
import type { AvisoInicio } from "./contrato";
import css from "./estudio.module.css";

// Ids dos avisos já dispensados, separados por vírgula. O evento avisa as outras faixas desta aba;
// "storage" cobre as outras abas.
const CHAVE = "yoka-faixas-vistas";
const EVENTO = "yoka-faixas";

function lerVistas(): string {
  try {
    return localStorage.getItem(CHAVE) ?? "";
  } catch {
    return "";
  }
}

function ouvir(avisar: () => void) {
  window.addEventListener(EVENTO, avisar);
  window.addEventListener("storage", avisar);
  return () => {
    window.removeEventListener(EVENTO, avisar);
    window.removeEventListener("storage", avisar);
  };
}

// No servidor não há localStorage: "*" esconde tudo e a faixa só aparece depois da hidratação.
const todasVistas = () => "*";

function marcarVista(id: string) {
  try {
    const lista = lerVistas().split(",").filter(Boolean).slice(-20);
    localStorage.setItem(CHAVE, [...lista.filter((item) => item !== id), id].join(","));
  } catch {
    /* Sem armazenamento, some só nesta tela. */
  }
  window.dispatchEvent(new Event(EVENTO));
}

// Anúncio da equipe e recado individual. O urgente pede "Entendi" para sair.
export function Faixas({ anuncio, recado }: { anuncio: AvisoInicio | null; recado: AvisoInicio | null }) {
  const vistas = useSyncExternalStore(ouvir, lerVistas, todasVistas);
  const visivel = useCallback((aviso: AvisoInicio | null) => aviso && vistas !== "*" && !vistas.split(",").includes(aviso.id), [vistas]);
  const lista = [recado, anuncio].filter((aviso): aviso is AvisoInicio => Boolean(visivel(aviso)));
  if (lista.length === 0) return null;
  return (
    <div className={css.faixas}>
      {lista.map((aviso) => {
        const Icone = aviso.nivel === "urgente" ? TriangleAlert : aviso.nivel === "aviso" ? Info : Megaphone;
        const urgente = aviso.nivel === "urgente";
        return (
          <div key={aviso.id} className={css.faixa} data-nivel={aviso.nivel} role={urgente ? "alert" : "status"}>
            <span className={css.faixaIcone} aria-hidden="true"><Icone size={16} /></span>
            <p>
              <span className="sr-only">{rotuloDoNivel(aviso.nivel)}: </span>
              {aviso.id === recado?.id ? <strong>Recado para você · </strong> : null}
              {aviso.texto}
            </p>
            {urgente ? (
              <button type="button" className="y-btn y-btn--sm y-btn--rosa" onClick={() => marcarVista(aviso.id)}>
                {rotuloDispensa(aviso.nivel)}
              </button>
            ) : (
              <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label={rotuloDispensa(aviso.nivel)} onClick={() => marcarVista(aviso.id)}>
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
