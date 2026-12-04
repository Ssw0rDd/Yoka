"use client";

import type { ReactNode } from "react";

// Checkbox nativo com role="switch": teclado e formulário de graça, visual de chave pelo CSS.
export function Interruptor({
  ligado,
  mudar,
  children,
  desativado,
  descricao,
}: {
  ligado: boolean;
  mudar: (ligado: boolean) => void;
  children: ReactNode;
  desativado?: boolean;
  descricao?: ReactNode;
}) {
  return (
    <label className="y-interruptor" style={desativado ? { opacity: 0.55, cursor: "not-allowed" } : undefined}>
      <input
        type="checkbox"
        role="switch"
        checked={ligado}
        disabled={desativado}
        aria-checked={ligado}
        onChange={(evento) => mudar(evento.currentTarget.checked)}
      />
      <span className="y-interruptor-trilho" aria-hidden="true" />
      <span>
        {children}
        {descricao ? <span style={{ display: "block", fontSize: 12.5, color: "var(--t3)" }}>{descricao}</span> : null}
      </span>
    </label>
  );
}
