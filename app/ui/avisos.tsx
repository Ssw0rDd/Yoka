"use client";

import { CircleAlert, CircleCheck, Info } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

export type TipoAviso = "ok" | "erro" | "info";
type Aviso = { id: number; texto: string; tipo: TipoAviso; saindo: boolean };
type Avisar = (texto: string, tipo?: TipoAviso) => void;

// Toasts do app. Fora do provider, avisar não faz nada (não quebra).
const Contexto = createContext<Avisar>(() => {});

export function useAvisos(): Avisar {
  return useContext(Contexto);
}

const ICONE = { ok: CircleCheck, erro: CircleAlert, info: Info } as const;

export function AvisosProvider({ children }: { children: ReactNode }) {
  const [lista, setLista] = useState<Aviso[]>([]);
  const proximo = useRef(1);

  const tirar = useCallback((id: number) => {
    setLista((atual) => atual.map((item) => (item.id === id ? { ...item, saindo: true } : item)));
    // Marca como saindo, espera a animação de saída (240ms) e só então tira da lista.
    window.setTimeout(() => setLista((atual) => atual.filter((item) => item.id !== id)), 240);
  }, []);

  const avisar = useCallback<Avisar>((texto, tipo = "info") => {
    if (!texto) return;
    const id = proximo.current++;
    // No máximo 4 na tela; erro fica mais tempo para dar tempo de ler.
    setLista((atual) => [...atual.slice(-3), { id, texto, tipo, saindo: false }]);
    window.setTimeout(() => tirar(id), tipo === "erro" ? 6000 : 3600);
  }, [tirar]);

  const valor = useMemo(() => avisar, [avisar]);

  return (
    <Contexto.Provider value={valor}>
      {children}
      <div className="y-avisos" role="status" aria-live="polite">
        {lista.map((item) => {
          const Icone = ICONE[item.tipo];
          return (
            <div key={item.id} className="y-aviso" data-tipo={item.tipo} data-saindo={item.saindo}>
              <Icone size={18} aria-hidden="true" />
              <span>{item.texto}</span>
            </div>
          );
        })}
      </div>
    </Contexto.Provider>
  );
}
