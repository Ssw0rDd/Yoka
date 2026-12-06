const filas = new Map<string, Promise<void>>();

export function gravarEmOrdem<T>(chave: string, valor: T, salvar: (valor: T) => Promise<void>): Promise<void> {
  const anterior = filas.get(chave);
  const tarefa = anterior ? anterior.catch(() => {}).then(() => salvar(valor)) : salvar(valor);
  filas.set(chave, tarefa);
  const limpar = () => {
    if (filas.get(chave) === tarefa) filas.delete(chave);
  };
  void tarefa.then(limpar, limpar);
  return tarefa;
}
