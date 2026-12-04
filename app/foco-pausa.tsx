"use client";

import { useEffect } from "react";
import { ALVO_FOCO_PAUSA, focarPausaDeNovo } from "@/lib/cliente/foco";

// Estado de módulo, não de componente: sobrevive à troca entre a tela de pausa e o estúdio.
let ultimaPausaFocada: string | null = null;
let voltarAoCampo = false;

// Quando a pausa acaba, o estúdio consome esta marca uma vez para devolver o foco ao campo.
export function marcarVoltaDaPausa() {
  voltarAoCampo = true;
}

export function consumirVoltaDaPausa() {
  const voltou = voltarAoCampo;
  voltarAoCampo = false;
  return voltou;
}

export function FocoDaPausa({ chave }: { chave: string }) {
  useEffect(() => {
    marcarVoltaDaPausa();
    // Só puxa o foco para a tela quando a pausa mudou (outro prazo ou motivo); um refresh não rouba o foco.
    if (!focarPausaDeNovo(chave, ultimaPausaFocada)) return;
    ultimaPausaFocada = chave;
    document.getElementById(ALVO_FOCO_PAUSA)?.focus();
  }, [chave]);
  return null;
}
