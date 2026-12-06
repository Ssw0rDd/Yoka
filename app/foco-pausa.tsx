"use client";

import { useEffect } from "react";
import { ALVO_FOCO_PAUSA, focarPausaDeNovo } from "@/lib/cliente/foco";

let ultimaPausaFocada: string | null = null;
let voltarAoCampo = false;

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
    if (!focarPausaDeNovo(chave, ultimaPausaFocada)) return;
    ultimaPausaFocada = chave;
    document.getElementById(ALVO_FOCO_PAUSA)?.focus();
  }, [chave]);
  return null;
}
