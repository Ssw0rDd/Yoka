"use client";

import type { CSSProperties } from "react";
import css from "./voz.module.css";

export type FaseVoz = "ouvindo" | "pensando" | "falando";

export function forcaDaVoz(nivel: number): number {
  if (!Number.isFinite(nivel) || nivel <= 0.012) return 0;
  return Math.min(1, (nivel - 0.012) * 6);
}

export function OrbeVoz({ fase, nivel, parado, mudo }: { fase: FaseVoz; nivel: number; parado: boolean; mudo: boolean }) {
  const forca = parado || mudo ? 0 : forcaDaVoz(nivel);
  return (
    <div className={css.orbe} data-fase={fase} data-mudo={mudo} style={{ "--forca": forca.toFixed(3) } as CSSProperties}>
      <span className={css.orbeAura} />
      <span className={css.orbeCorpo}>
        <i className={css.mancha} data-m="1" />
        <i className={css.mancha} data-m="2" />
        <i className={css.mancha} data-m="3" />
        <i className={css.mancha} data-m="4" />
        <i className={css.orbeLuz} />
      </span>
    </div>
  );
}
