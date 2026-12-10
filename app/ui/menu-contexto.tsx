"use client";

import type { LucideIcon } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type MouseEvent as EventoDoMouse, type ReactNode } from "react";
import { createPortal } from "react-dom";
import css from "./menu-contexto.module.css";

export type OpcaoMenu = {
  rotulo: string;
  icone?: LucideIcon;
  acao: () => void;
  perigo?: boolean;
  desligada?: boolean;
  dica?: string;
};
export type GruposMenu = (OpcaoMenu | false | null | undefined | 0)[][];
type AbrirMenu = (evento: EventoDoMouse<HTMLElement>, titulo: string, grupos: GruposMenu) => void;

const Contexto = createContext<AbrirMenu | null>(null);

export function useMenuContexto(): AbrirMenu | null {
  return useContext(Contexto);
}

function ehBotaoDeMenu(elemento: HTMLElement) {
  return elemento.getAttribute("aria-haspopup") === "menu";
}

type Aberto = { x: number; y: number; titulo: string; grupos: OpcaoMenu[][]; origem: HTMLElement; foco: HTMLElement | null };

export function MenuContextoProvider({ children }: { children: ReactNode }) {
  const [aberto, setAberto] = useState<Aberto | null>(null);
  const abertoAgora = useRef<Aberto | null>(null);
  useEffect(() => {
    abertoAgora.current = aberto;
  }, [aberto]);

  const abrir = useCallback<AbrirMenu>((evento, titulo, grupos) => {
    const limpos = grupos.map((grupo) => grupo.filter((opcao): opcao is OpcaoMenu => Boolean(opcao))).filter((grupo) => grupo.length > 0);
    if (!limpos.length) return;
    evento.preventDefault();
    evento.stopPropagation();
    const origem = evento.currentTarget;
    let x = evento.clientX;
    let y = evento.clientY;
    if (x === 0 && y === 0) {
      const caixa = origem.getBoundingClientRect();
      x = caixa.left + 16;
      y = caixa.top + caixa.height / 2;
    }
    const foco = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    if (abertoAgora.current?.origem === origem && ehBotaoDeMenu(origem)) {
      origem.focus({ preventScroll: true });
      setAberto(null);
      return;
    }
    setAberto({ x, y, titulo, grupos: limpos, origem, foco });
  }, []);

  const fechar = useCallback(() => setAberto(null), []);

  return (
    <Contexto.Provider value={abrir}>
      {children}
      {aberto ? <Menu aberto={aberto} fechar={fechar} /> : null}
    </Contexto.Provider>
  );
}

function Menu({ aberto, fechar }: { aberto: Aberto; fechar: () => void }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    const margem = 8;
    const width = menu.offsetWidth;
    const height = menu.offsetHeight;
    const esquerda = Math.max(margem, Math.min(aberto.x, window.innerWidth - width - margem));
    const topo = Math.max(margem, Math.min(aberto.y + height + margem > window.innerHeight ? aberto.y - height : aberto.y, window.innerHeight - height - margem));
    menu.style.left = `${esquerda}px`;
    menu.style.top = `${topo}px`;
    menu.style.transformOrigin = `${aberto.x - esquerda}px ${aberto.y - topo}px`;
    (menu.querySelector<HTMLElement>("[role=menuitem]:not([aria-disabled=true])") ?? menu.querySelector<HTMLElement>("[role=menuitem]"))?.focus({ preventScroll: true });
  }, [aberto]);

  useEffect(() => {
    const opcoes = () => [...(ref.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const devolverFoco = () => {
      if (aberto.foco?.isConnected) aberto.foco.focus({ preventScroll: true });
    };
    const fora = (evento: PointerEvent) => {
      const alvo = evento.target as Node;
      if (ehBotaoDeMenu(aberto.origem) && aberto.origem.contains(alvo)) return;
      if (!ref.current?.contains(alvo)) fechar();
    };
    const tecla = (evento: KeyboardEvent) => {
      const lista = opcoes();
      const agora = lista.indexOf(document.activeElement as HTMLElement);
      const ir = (indice: number) => {
        evento.preventDefault();
        evento.stopPropagation();
        lista[(indice + lista.length) % lista.length]?.focus();
      };
      if (evento.key === "Escape") {
        evento.preventDefault();
        evento.stopPropagation();
        devolverFoco();
        fechar();
      } else if (evento.key === "ArrowDown") ir(agora + 1);
      else if (evento.key === "ArrowUp") ir(agora < 0 ? -1 : agora - 1);
      else if (evento.key === "Home") ir(0);
      else if (evento.key === "End") ir(-1);
      else if (evento.key === "Tab") {
        evento.preventDefault();
        devolverFoco();
        fechar();
      }
    };
    const sair = () => fechar();
    const rolou = (evento: Event) => {
      const alvo = evento.target;
      if (alvo === document || (alvo instanceof Node && alvo.contains(aberto.origem))) fechar();
    };
    const antes = aberto.origem.getAttribute("aria-expanded");
    if (ehBotaoDeMenu(aberto.origem)) aberto.origem.setAttribute("aria-expanded", "true");
    window.addEventListener("pointerdown", fora, true);
    window.addEventListener("keydown", tecla, true);
    window.addEventListener("resize", sair);
    window.addEventListener("blur", sair);
    window.addEventListener("scroll", rolou, true);
    return () => {
      if (ehBotaoDeMenu(aberto.origem)) {
        if (antes === null) aberto.origem.removeAttribute("aria-expanded");
        else aberto.origem.setAttribute("aria-expanded", antes);
      }
      window.removeEventListener("pointerdown", fora, true);
      window.removeEventListener("keydown", tecla, true);
      window.removeEventListener("resize", sair);
      window.removeEventListener("blur", sair);
      window.removeEventListener("scroll", rolou, true);
    };
  }, [aberto, fechar]);

  return createPortal(
    <div
      ref={ref}
      className={css.menu}
      role="menu"
      aria-label={aberto.titulo}
      style={{ left: aberto.x, top: aberto.y }}
      onContextMenu={(evento) => evento.preventDefault()}
    >
      <p className={css.titulo} aria-hidden="true">{aberto.titulo}</p>
      {aberto.grupos.map((grupo, indice) => (
        <div key={indice} role="group" className={css.grupo}>
          {grupo.map((opcao) => {
            const Icone = opcao.icone;
            return (
              <button
                key={opcao.rotulo}
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={css.opcao}
                data-perigo={opcao.perigo || undefined}
                aria-disabled={opcao.desligada || undefined}
                onClick={() => {
                  if (opcao.desligada) return;
                  fechar();
                  if (aberto.foco?.isConnected) aberto.foco.focus({ preventScroll: true });
                  opcao.acao();
                }}
              >
                {Icone ? <Icone size={15} aria-hidden="true" /> : <span className={css.semIcone} aria-hidden="true" />}
                <span className={css.texto}>
                  {opcao.rotulo}
                  {opcao.dica ? <small>{opcao.dica}</small> : null}
                </span>
              </button>
            );
          })}
        </div>
      ))}
    </div>,
    document.body,
  );
}
