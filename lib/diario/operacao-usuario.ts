const chavePainel = Symbol("painel");
const filas = new Map<string | symbol, Promise<void>>();

async function naFila<T>(chave: string | symbol, executar: () => Promise<T>): Promise<T> {
  const anterior = filas.get(chave) ?? Promise.resolve();
  let liberar!: () => void;
  const atual = new Promise<void>((resolver) => { liberar = resolver; });
  filas.set(chave, atual);
  await anterior;
  try {
    return await executar();
  } finally {
    liberar();
    if (filas.get(chave) === atual) filas.delete(chave);
  }
}

export function operacaoDoUsuario<T>(userId: string, executar: () => Promise<T>): Promise<T> {
  return naFila(userId, executar);
}

export function operacaoDoPainel<T>(executar: () => Promise<T>): Promise<T> {
  return naFila(chavePainel, executar);
}
