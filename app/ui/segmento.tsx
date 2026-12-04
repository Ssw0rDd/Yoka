"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

type Opcao<T extends string> = { valor: T; rotulo: ReactNode; titulo?: string };

// Botões lado a lado com uma pílula que desliza até o escolhido.
export function Segmento<T extends string>({
  opcoes,
  valor,
  mudar,
  rotulo,
  className,
}: {
  opcoes: Opcao<T>[];
  valor: T;
  mudar: (valor: T) => void;
  rotulo: string;
  className?: string;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const [pilula, setPilula] = useState<{ x: number; largura: number } | null>(null);

  useLayoutEffect(() => {
    const raiz = caixa.current;
    if (!raiz) return;
    // Mede antes da pintura e de novo quando o grupo muda de largura (fonte carregando, tela girando).
    // O -4 desconta o left: 4px da pílula no CSS.
    const medir = () => {
      const botao = raiz.querySelector<HTMLButtonElement>(`button[data-valor="${CSS.escape(valor)}"]`);
      if (!botao) return;
      setPilula({ x: botao.offsetLeft - 4, largura: botao.offsetWidth });
    };
    medir();
    const observador = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(medir);
    observador?.observe(raiz);
    return () => observador?.disconnect();
  }, [valor, opcoes.length]);

  return (
    <div ref={caixa} className={className ? `y-segmento ${className}` : "y-segmento"} role="group" aria-label={rotulo}>
      {pilula ? (
        <span className="y-segmento-pilula" aria-hidden="true" style={{ width: pilula.largura, transform: `translateX(${pilula.x}px)` }} />
      ) : null}
      {opcoes.map((opcao) => (
        <button
          key={opcao.valor}
          type="button"
          data-valor={opcao.valor}
          aria-pressed={opcao.valor === valor}
          title={opcao.titulo}
          onClick={() => mudar(opcao.valor)}
        >
          {opcao.rotulo}
        </button>
      ))}
    </div>
  );
}
