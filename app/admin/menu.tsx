"use client";

import { MoreHorizontal } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import estilo from "./admin.module.css";

const MARGEM = 8;
const FOLGA = 6;

export function MenuLinha({ aberto, alternar, fechar, rotulo, children }: {
  aberto: boolean;
  alternar: () => void;
  fechar: () => void;
  rotulo: string;
  children: ReactNode;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const id = useId();

  useLayoutEffect(() => {
    const menu = lista.current;
    const ancora = botao.current?.getBoundingClientRect();
    if (!aberto || !menu || !ancora) return;
    const largura = menu.offsetWidth;
    const altura = menu.offsetHeight;
    const abaixo = window.innerHeight - ancora.bottom - FOLGA - MARGEM;
    const acima = ancora.top - FOLGA - MARGEM;
    const paraCima = altura > abaixo && acima > abaixo;
    const espaco = Math.max(120, paraCima ? acima : abaixo);
    const usada = Math.min(altura, espaco);
    menu.style.maxHeight = `${espaco}px`;
    menu.style.top = `${Math.max(MARGEM, paraCima ? ancora.top - FOLGA - usada : ancora.bottom + FOLGA)}px`;
    menu.style.left = `${Math.max(MARGEM, Math.min(ancora.right - largura, window.innerWidth - largura - MARGEM))}px`;
    menu.dataset.lado = paraCima ? "cima" : "baixo";
    menu.querySelector<HTMLElement>("[role=menuitem]:not(:disabled)")?.focus({ preventScroll: true });
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    const devolverFoco = () => botao.current?.focus({ preventScroll: true });
    const fora = (evento: PointerEvent) => {
      const alvo = evento.target as Node;
      if (!caixa.current?.contains(alvo) && !lista.current?.contains(alvo)) fechar();
    };
    const tecla = (evento: KeyboardEvent) => {
      const itens = Array.from(lista.current?.querySelectorAll<HTMLElement>("[role=menuitem]:not(:disabled)") ?? []);
      const atual = itens.indexOf(document.activeElement as HTMLElement);
      const ir = (indice: number) => {
        if (!itens.length) return;
        evento.preventDefault();
        itens[(indice + itens.length) % itens.length]?.focus();
      };
      if (evento.key === "Escape") {
        evento.preventDefault();
        evento.stopPropagation();
        fechar();
        devolverFoco();
      } else if (evento.key === "Tab") {
        evento.preventDefault();
        fechar();
        devolverFoco();
      } else if (evento.key === "ArrowDown") ir(atual + 1);
      else if (evento.key === "ArrowUp") ir(atual < 0 ? -1 : atual - 1);
      else if (evento.key === "Home") ir(0);
      else if (evento.key === "End") ir(-1);
    };
    const sair = () => fechar();
    const rolou = (evento: Event) => {
      const alvo = evento.target;
      if (!(alvo instanceof Node) || alvo.contains(botao.current)) fechar();
    };
    window.addEventListener("pointerdown", fora, true);
    window.addEventListener("keydown", tecla, true);
    window.addEventListener("scroll", rolou, true);
    window.addEventListener("resize", sair);
    window.addEventListener("blur", sair);
    return () => {
      window.removeEventListener("pointerdown", fora, true);
      window.removeEventListener("keydown", tecla, true);
      window.removeEventListener("scroll", rolou, true);
      window.removeEventListener("resize", sair);
      window.removeEventListener("blur", sair);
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
      {aberto
        ? createPortal(
          <div
            ref={lista}
            id={id}
            role="menu"
            aria-label={rotulo}
            className={estilo.menuLista}
            onClick={() => {
              fechar();
              botao.current?.focus({ preventScroll: true });
            }}
          >
            {children}
          </div>,
          document.body,
        )
        : null}
    </div>
  );
}
