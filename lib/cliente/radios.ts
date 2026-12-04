import type { KeyboardEvent } from "react";

// Setas, Home e End num grupo de botões role="radio": move o foco e já seleciona, como um radio nativo.
export function navegarRadios(evento: KeyboardEvent<HTMLDivElement>) {
  if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].includes(evento.key)) return;
  const opcoes = [...evento.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="radio"]')];
  const atual = opcoes.indexOf(evento.target as HTMLButtonElement);
  if (atual < 0) return;
  evento.preventDefault();
  const proximo = evento.key === "Home" ? 0
    : evento.key === "End" ? opcoes.length - 1
    : (atual + (["ArrowRight", "ArrowDown"].includes(evento.key) ? 1 : -1) + opcoes.length) % opcoes.length;
  opcoes[proximo]!.focus();
  opcoes[proximo]!.click();
}
