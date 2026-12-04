// Peças de cancelamento do turno: erro próprio, prazo com AbortSignal e volta da prova.
export class Cancelado extends Error {
  constructor() {
    super("cancelado");
    this.name = "Cancelado";
  }
}

export function ehCancelado(erro: unknown): boolean {
  // Confere o nome também: um erro recriado fora desta classe perde o instanceof.
  return erro instanceof Cancelado || (erro instanceof Error && erro.name === "Cancelado");
}

// Turno cancelado não deixa prova pela metade no chat: volta a versão de antes.
export function reverterProva<T>(chat: { exam: T }, anterior: T, cancelado: boolean) {
  if (cancelado) chat.exam = anterior;
}

// Junta prazo e cancelamento de fora num sinal só. Chame parar() no fim para soltar timer e ouvinte.
export function sinalComPrazo(prazoMs: number, externo?: AbortSignal): { signal: AbortSignal; parar: () => void } {
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), prazoMs);
  const cortar = () => controle.abort();
  if (externo?.aborted) controle.abort();
  else externo?.addEventListener("abort", cortar, { once: true });
  return {
    signal: controle.signal,
    parar: () => {
      clearTimeout(timer);
      externo?.removeEventListener("abort", cortar);
    },
  };
}
