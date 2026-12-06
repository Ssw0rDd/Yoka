export class Cancelado extends Error {
  constructor() {
    super("cancelado");
    this.name = "Cancelado";
  }
}

export function ehCancelado(erro: unknown): boolean {
  return erro instanceof Cancelado || (erro instanceof Error && erro.name === "Cancelado");
}

export function reverterProva<T>(chat: { exam: T }, anterior: T, cancelado: boolean) {
  if (cancelado) chat.exam = anterior;
}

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
