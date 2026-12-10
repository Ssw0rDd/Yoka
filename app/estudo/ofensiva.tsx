import { ofensivaMaisNova, rotuloDaOfensiva, type OfensivaCurta } from "@/lib/preparo/ofensiva-curta";
import css from "./ofensiva.module.css";

let vista: { userId: string; ofensiva: OfensivaCurta } | null = null;

export function ofensivaInicial(userId: string, doServidor: OfensivaCurta): OfensivaCurta {
  return vista?.userId === userId ? ofensivaMaisNova(vista.ofensiva, doServidor) : doServidor;
}

export function guardarOfensiva(userId: string, ofensiva: OfensivaCurta) {
  if (typeof window === "undefined") return;
  vista = { userId, ofensiva };
}

export const OFENSIVA_NO_TOPO = css.noTopo;

export function IconeChama({ tamanho = 14, acesa = false, className }: { tamanho?: number; acesa?: boolean; className?: string }) {
  return (
    <svg
      className={className ? `${css.chama} ${className}` : css.chama}
      data-acesa={acesa}
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <g className={css.chamaCorpo}>
        <path className={css.chamaFora} d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4" />
        <path className={css.chamaMiolo} d="M12 13.4c1.5 1.4 2.5 2.7 2.5 4.1a2.5 2.5 0 0 1-5 0c0-1.4 1-2.7 2.5-4.1z" />
      </g>
    </svg>
  );
}

export function SeloOfensiva({ ofensiva, className }: { ofensiva: OfensivaCurta; className?: string }) {
  const rotulo = rotuloDaOfensiva(ofensiva);
  return (
    <span className={className ? `${css.ofensiva} ${className}` : css.ofensiva} data-hoje={ofensiva.hojeConta} role="img" aria-label={rotulo} title={rotulo}>
      <IconeChama acesa={ofensiva.hojeConta} />
      <span key={ofensiva.atual} className={css.numero}>{ofensiva.atual}</span>
    </span>
  );
}
