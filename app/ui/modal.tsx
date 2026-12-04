"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

type Props = {
  aberto: boolean;
  fechar: () => void;
  titulo: ReactNode;
  children: ReactNode;
  rodape?: ReactNode;
  tamanho?: "normal" | "largo" | "cheio";
  icone?: ReactNode;
};

// <dialog> nativo: Esc, foco preso e fundo inerte vêm do navegador.
export function Modal({ aberto, fechar, titulo, children, rodape, tamanho = "normal", icone }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const tituloId = useId();
  const fecharRef = useRef(fechar);
  useEffect(() => {
    fecharRef.current = fechar;
  }, [fechar]);

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (aberto && !dialogo.open) {
      // Guarda quem tinha o foco para devolver ao fechar, se ainda estiver na página.
      const antes = document.activeElement as HTMLElement | null;
      dialogo.showModal();
      return () => {
        if (dialogo.open) dialogo.close();
        if (antes?.isConnected) antes.focus();
      };
    }
    if (!aberto && dialogo.open) dialogo.close();
  }, [aberto]);

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    // Esc dispara "cancel"; o navegador fecharia sozinho e o estado "aberto" ficaria true. Quem fecha é o pai.
    const aoCancelar = (evento: Event) => {
      evento.preventDefault();
      fecharRef.current();
    };
    dialogo.addEventListener("cancel", aoCancelar);
    return () => dialogo.removeEventListener("cancel", aoCancelar);
  }, []);

  // No onClick abaixo: alvo igual ao próprio <dialog> é clique no fundo escurecido (::backdrop), então fecha.
  const classe = tamanho === "largo" ? "y-modal y-modal--largo" : tamanho === "cheio" ? "y-modal y-modal--cheio" : "y-modal";

  return (
    <dialog
      ref={ref}
      className={classe}
      aria-labelledby={tituloId}
      onClick={(evento) => {
        if (evento.target === evento.currentTarget) fechar();
      }}
    >
      {aberto ? (
        <>
          <div className="y-modal-topo">
            {icone}
            <h2 id={tituloId}>{titulo}</h2>
            <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Fechar" onClick={fechar}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="y-modal-corpo">{children}</div>
          {rodape ? <div className="y-modal-rodape">{rodape}</div> : null}
        </>
      ) : null}
    </dialog>
  );
}
