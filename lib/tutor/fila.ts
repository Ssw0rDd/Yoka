// Limita quantas chamadas ao mesmo provedor saem ao mesmo tempo.
// Rajada de chamadas é o que mais dispara 429; a fila segura o excesso em vez de errar.
import { Cancelado } from "./cancelamento";

type Espera = { prioridade: number; liberar: () => void };

export class Fila {
  private ativos = 0;
  private espera: Espera[] = [];

  constructor(private readonly limite: number) {}

  async rodar<T>(tarefa: () => Promise<T>, prioridade = 0, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) throw new Cancelado();
    if (this.ativos < this.limite) this.ativos += 1;
    // Quem já está rodando termina. Quem espera com prioridade maior passa na frente;
    // a mesma prioridade segue a ordem de chegada.
    else {
      await new Promise<void>((liberar, rejeitar) => {
        const item: Espera = {
          prioridade,
          liberar: () => {
            signal?.removeEventListener("abort", cancelar);
            liberar();
          },
        };
        const cancelar = () => {
          const indice = this.espera.indexOf(item);
          if (indice < 0) return;
          this.espera.splice(indice, 1);
          signal?.removeEventListener("abort", cancelar);
          rejeitar(new Cancelado());
        };
        this.espera.push(item);
        this.espera.sort((a, b) => b.prioridade - a.prioridade);
        signal?.addEventListener("abort", cancelar, { once: true });
      });
    }
    try {
      if (signal?.aborted) throw new Cancelado();
      return await tarefa();
    } finally {
      const proximo = this.espera.shift();
      if (proximo) proximo.liberar();
      else this.ativos -= 1;
    }
  }

  get emEspera(): number {
    return this.espera.length;
  }

  // Rodando mais esperando: é o que decide qual chave da Kafox recebe a próxima chamada.
  get carga(): number {
    return this.ativos + this.espera.length;
  }
}
