"use client";

import { useContagem, useNaTela } from "./movimento";

type Props = {
  valor: number;
  formatar?: (n: number) => string;
  duracao?: number;
  className?: string;
};

const inteiro = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

// Número que sobe animado quando entra na tela. O leitor de tela lê só o valor final, não a contagem.
export function Contador({ valor, formatar = (n) => inteiro.format(Math.round(n)), duracao, className }: Props) {
  const [ref, visto] = useNaTela<HTMLSpanElement>();
  const atual = useContagem(valor, visto, duracao);
  return (
    <span ref={ref} className={className} style={{ fontVariantNumeric: "tabular-nums" }}>
      <span aria-hidden="true">{formatar(visto ? atual : 0)}</span>
      <span className="sr-only">{formatar(valor)}</span>
    </span>
  );
}
