"use client";

import { useEffect, useState } from "react";
import { pausaAoRenovar, type Pausa } from "@/lib/identidade/pausa";

export function usePausa(token = 0): Pausa | null {
  const [estado, setEstado] = useState<{ pausa: Pausa | null; visto: number }>({ pausa: null, visto: token });
  const renovado = pausaAoRenovar(estado.pausa, token, estado.visto);
  if (renovado.visto !== estado.visto) setEstado(renovado);

  useEffect(() => {
    const ouvir = (evento: Event) => {
      const detalhe = (evento as CustomEvent<Pausa>).detail;
      if (!detalhe || typeof detalhe !== "object") return;
      setEstado((atual) => ({
        visto: atual.visto,
        pausa: {
          motivo: typeof detalhe.motivo === "string" ? detalhe.motivo : null,
          ate: typeof detalhe.ate === "string" ? detalhe.ate : null,
        },
      }));
    };
    window.addEventListener("yoka-pausa", ouvir);
    return () => window.removeEventListener("yoka-pausa", ouvir);
  }, []);

  return renovado.pausa;
}
