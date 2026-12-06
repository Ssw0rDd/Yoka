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
    this.itens.delete(chave);
    this.itens.set(chave, { ate: this.agora() + this.prazoMs, valor });
    while (this.itens.size > this.maximo) {
      const maisVelha = this.itens.keys().next().value;
      if (maisVelha === undefined) break;
      this.itens.delete(maisVelha);
    }
  }
}
