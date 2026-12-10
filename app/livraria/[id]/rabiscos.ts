"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { atalhoDesfazerDesenho } from "@/lib/desenho/atalhos";
import { tracosSchema, type Traco } from "@/lib/desenho/validar";

export type Rabiscos = Record<number, Traco[]>;

const TETO_GUARDADO = 1_500_000;
const chaveDe = (id: string) => `yoka-livraria-rabiscos:${id}`;

export function lerRabiscos(id: string): Rabiscos {
  try {
    const bruto: unknown = JSON.parse(window.localStorage.getItem(chaveDe(id)) ?? "{}");
    if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return {};
    const lidos: Rabiscos = {};
    for (const [pagina, tracos] of Object.entries(bruto)) {
      const numero = Number(pagina);
      const validos = tracosSchema.safeParse(tracos);
      if (Number.isInteger(numero) && numero >= 1 && validos.success && validos.data.length) lidos[numero] = validos.data;
    }
    return lidos;
  } catch {
    return {};
  }
}

export function guardarRabiscos(id: string, rabiscos: Rabiscos): boolean {
  try {
    const json = JSON.stringify(rabiscos);
    if (json.length > TETO_GUARDADO) return false;
    if (json === "{}") window.localStorage.removeItem(chaveDe(id));
    else window.localStorage.setItem(chaveDe(id), json);
    return true;
  } catch {
    return false;
  }
}

export function useRabiscos(id: string, atalho: boolean) {
  const [rabiscos, setRabiscos] = useState<Rabiscos>(() => (typeof window === "undefined" ? {} : lerRabiscos(id)));
  const [falhou, setFalhou] = useState(false);
  const [passos, setPassos] = useState(0);
  const atual = useRef(rabiscos);
  const historico = useRef<Rabiscos[]>([]);
  const timer = useRef<number | null>(null);

  const gravar = useCallback((novos: Rabiscos) => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setFalhou(!guardarRabiscos(id, novos));
    }, 400);
  }, [id]);

  useEffect(() => () => {
    if (!timer.current) return;
    window.clearTimeout(timer.current);
    guardarRabiscos(id, atual.current);
  }, [id]);

  const trocar = useCallback((novos: Rabiscos, guardarPasso: boolean) => {
    if (guardarPasso) historico.current = [...historico.current.slice(-29), atual.current];
    atual.current = novos;
    setRabiscos(novos);
    setPassos(historico.current.length);
    gravar(novos);
  }, [gravar]);

  const mudarPagina = useCallback((pagina: number, fazer: (anterior: Traco[]) => Traco[]) => {
    const anterior = atual.current[pagina] ?? [];
    const novos = fazer(anterior);
    if (novos === anterior) return;
    const proximo = { ...atual.current };
    if (novos.length) proximo[pagina] = novos;
    else delete proximo[pagina];
    trocar(proximo, true);
  }, [trocar]);

  const desfazer = useCallback(() => {
    const anterior = historico.current.pop();
    if (anterior) trocar(anterior, false);
  }, [trocar]);

  const limpar = useCallback(() => {
    if (Object.keys(atual.current).length) trocar({}, true);
  }, [trocar]);

  useEffect(() => {
    if (!atalho) return;
    const aoTeclar = (evento: KeyboardEvent) => {
      if (!historico.current.length || !atalhoDesfazerDesenho(evento)) return;
      evento.preventDefault();
      desfazer();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [atalho, desfazer]);

  return {
    rabiscos,
    mudarPagina,
    desfazer,
    limpar,
    podeDesfazer: passos > 0,
    temRabisco: Object.keys(rabiscos).length > 0,
    falhou,
  };
}
