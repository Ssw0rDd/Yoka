"use client";

import { useEffect, useRef, useState } from "react";

export function prefereMenosMovimento(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

// Liga quando o elemento entra na tela, uma vez. Serve para gráficos e números subirem à vista.
export function useNaTela<T extends Element>(margem = "0px 0px -10% 0px") {
  const ref = useRef<T>(null);
  const [visto, setVisto] = useState(false);
  useEffect(() => {
    const alvo = ref.current;
    if (!alvo || visto) return;
    if (typeof IntersectionObserver === "undefined") {
      const quadro = requestAnimationFrame(() => setVisto(true));
      return () => cancelAnimationFrame(quadro);
    }
    const observador = new IntersectionObserver((entradas) => {
      if (entradas.some((entrada) => entrada.isIntersecting)) {
        setVisto(true);
        observador.disconnect();
      }
    }, { rootMargin: margem });
    observador.observe(alvo);
    return () => observador.disconnect();
  }, [margem, visto]);
  return [ref, visto] as const;
}

// Ease-out cúbico: rápido no começo, assenta devagar no valor final.
const suavizar = (t: number) => 1 - Math.pow(1 - t, 3);

// Número que conta de onde estava até o valor novo.
export function useContagem(alvo: number, ligado = true, duracao = 1100): number {
  const [valor, setValor] = useState(0);
  const atual = useRef(0);
  useEffect(() => {
    if (!ligado) return;
    const imediato = prefereMenosMovimento() || !Number.isFinite(alvo);
    const de = atual.current;
    const inicio = performance.now();
    let quadro = 0;
    const passo = (agora: number) => {
      const t = imediato ? 1 : Math.min(1, (agora - inicio) / duracao);
      const proximo = de + (alvo - de) * suavizar(t);
      atual.current = proximo;
      setValor(proximo);
      if (t < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [alvo, ligado, duracao]);
  return valor;
}
