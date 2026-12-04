// Cache em memória com prazo. A mesma consulta em menos de uma hora não sai de novo para a rede.
export class CacheComPrazo<T> {
  private itens = new Map<string, { ate: number; valor: T }>();

  constructor(
    private readonly prazoMs: number,
    private readonly maximo: number,
    private readonly agora: () => number = Date.now,
  ) {}

  ler(chave: string): T | undefined {
    const item = this.itens.get(chave);
    if (!item) return undefined;
    if (item.ate <= this.agora()) {
      this.itens.delete(chave);
      return undefined;
    }
    return item.valor;
  }

  gravar(chave: string, valor: T): void {
    // Apaga antes de gravar para a chave ir para o fim da ordem do Map.
    this.itens.delete(chave);
    this.itens.set(chave, { ate: this.agora() + this.prazoMs, valor });
    while (this.itens.size > this.maximo) {
      // O Map guarda a ordem de inserção: a primeira chave é a gravada há mais tempo.
      const maisVelha = this.itens.keys().next().value;
      if (maisVelha === undefined) break;
      this.itens.delete(maisVelha);
    }
  }
}
