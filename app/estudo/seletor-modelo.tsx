"use client";

import { Check, ChevronDown, Lock, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import css from "./seletor-modelo.module.css";

// Igual em forma ao ModeloPublico de lib/tutor/modelos.
export type OpcaoModelo = { id: string; nome: string; descricao: string; planoMinimo: string; liberado: boolean; ligado: boolean };

const NOME_PLANO: Record<string, string> = { livre: "Livre", estudo: "Estudo", foco: "Foco", tutor: "Tutor" };
// Quatro pontos de força: mais pontos, modelo melhor.
const FORCA: Record<string, number> = { "yoka-leve": 1, "yoka-agil": 2, "yoka-pro": 3, "yoka-max": 4 };

function Forca({ id }: { id: string }) {
  const nivel = FORCA[id] ?? 1;
  return (
    <span className={css.forca} aria-hidden="true">
      {[1, 2, 3, 4].map((ponto) => <i key={ponto} data-cheio={ponto <= nivel} />)}
    </span>
  );
}

// Menu de escolha do modelo no rodapé do compositor. Modelos fora do plano ou pausados aparecem, mas travados.
export function SeletorModelo({
  modelos,
  atual,
  escolher,
  desativado,
}: {
  modelos: OpcaoModelo[];
  atual: string;
  escolher: (id: string) => Promise<void> | void;
  desativado?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const [trocando, setTrocando] = useState<string | null>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const lista = useId();
  const escolhido = modelos.find((modelo) => modelo.id === atual) ?? modelos[0];

  useEffect(() => {
    if (!aberto) return;
    const fora = (evento: PointerEvent) => {
      if (!caixa.current?.contains(evento.target as Node)) setAberto(false);
    };
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setAberto(false);
    };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    // Ao abrir, o foco vai para o modelo em uso, depois que o menu já está no DOM.
    const quadro = window.requestAnimationFrame(() => caixa.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus());
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", tecla);
      window.cancelAnimationFrame(quadro);
    };
  }, [aberto]);

  if (!escolhido) return null;

  async function trocar(id: string) {
    if (id === atual) {
      setAberto(false);
      return;
    }
    setTrocando(id);
    // O girador fica na opção até o servidor responder; o aviso de sucesso ou erro é de quem chama.
    try {
      await escolher(id);
      setAberto(false);
    } finally {
      setTrocando(null);
    }
  }

  return (
    <div className={css.seletor} ref={caixa}>
      <button
        type="button"
        className={css.botao}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-controls={lista}
        disabled={desativado}
        onClick={() => setAberto((valor) => !valor)}
      >
        <Sparkles size={14} aria-hidden="true" />
        <span>{escolhido.nome}</span>
        <ChevronDown size={14} aria-hidden="true" className={css.seta} />
      </button>
      {aberto ? (
        <div id={lista} className={css.menu} role="menu" aria-label="Modelo da Yoka">
          <p className={css.titulo}>Modelo da Yoka</p>
          {modelos.map((modelo, indice) => {
            const pode = modelo.liberado && modelo.ligado;
            const marcado = modelo.id === atual;
            return (
              <button
                key={modelo.id}
                type="button"
                role="menuitemradio"
                aria-checked={marcado}
                aria-disabled={!pode}
                className={css.opcao}
                data-marcado={marcado}
                data-bloqueado={!pode}
                style={{ "--i": indice } as CSSProperties}
                onClick={() => (pode ? void trocar(modelo.id) : undefined)}
                onKeyDown={(evento) => {
                  if (evento.key !== "ArrowDown" && evento.key !== "ArrowUp") return;
                  evento.preventDefault();
                  const itens = [...(caixa.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])];
                  const posicao = itens.indexOf(evento.currentTarget);
                  itens[(posicao + (evento.key === "ArrowDown" ? 1 : -1) + itens.length) % itens.length]?.focus();
                }}
              >
                <span className={css.opcaoTopo}>
                  <strong>{modelo.nome}</strong>
                  <Forca id={modelo.id} />
                  <span className={css.opcaoFim}>
                    {trocando === modelo.id ? (
                      <span className={css.girando} aria-label="Trocando" />
                    ) : marcado ? (
                      <Check size={15} aria-label="Em uso" />
                    ) : !modelo.ligado ? (
                      <span className={css.selo}>Pausado</span>
                    ) : !modelo.liberado ? (
                      <span className={css.selo}><Lock size={11} aria-hidden="true" /> {NOME_PLANO[modelo.planoMinimo] ?? modelo.planoMinimo}</span>
                    ) : null}
                  </span>
                </span>
                <span className={css.descricao}>{modelo.descricao}</span>
              </button>
            );
          })}
          {modelos.some((modelo) => !modelo.liberado) ? (
            <Link href="/planos" className={css.planos}>
              Ver planos para liberar modelos melhores
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
