"use client";

import { MoreHorizontal } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import estilo from "./admin.module.css";

// Menu de ações de uma linha. Fecha com Esc, clique fora ou depois de escolher.
export function MenuLinha({ aberto, alternar, fechar, rotulo, children }: {
  aberto: boolean;
  alternar: () => void;
  fechar: () => void;
  rotulo: string;
  children: ReactNode;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!aberto) return;
    const fora = (evento: PointerEvent) => {
      if (caixa.current && !caixa.current.contains(evento.target as Node)) fechar();
    };
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") {
        fechar();
        botao.current?.focus();
      }
      if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
        const itens = Array.from(caixa.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]:not(:disabled)") ?? []);
        if (!itens.length) return;
        evento.preventDefault();
        const atual = itens.indexOf(document.activeElement as HTMLButtonElement);
        const proximo = evento.key === "ArrowDown" ? (atual + 1) % itens.length : (atual - 1 + itens.length) % itens.length;
        itens[proximo]?.focus();
      }
    };
    // Foca o primeiro item no quadro seguinte, quando o menu já está no DOM.
    const quadro = requestAnimationFrame(() => caixa.current?.querySelector<HTMLButtonElement>("[role=menuitem]:not(:disabled)")?.focus());
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      cancelAnimationFrame(quadro);
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto, fechar]);

  return (
    <div className={estilo.menu} ref={caixa}>
      <button
        ref={botao}
        type="button"
        className="y-btn y-btn--fantasma y-btn--icone y-btn--sm"
        aria-label={rotulo}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-controls={aberto ? id : undefined}
        onClick={alternar}
      >
        <MoreHorizontal size={18} aria-hidden="true" />
      </button>
      {aberto ? (
        <div id={id} role="menu" className={estilo.menuLista} onClick={fechar}>
          {children}
        </div>
      ) : null}
    </div>
  );
}
