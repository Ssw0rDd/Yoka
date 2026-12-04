import { describe, expect, it } from "vitest";
import { Fila } from "./fila";
import { Cancelado } from "./cancelamento";

const pausa = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));

describe("fila", () => {
  it("não deixa passar mais que o limite ao mesmo tempo e entrega tudo", async () => {
    const fila = new Fila(2);
    let ativos = 0;
    let pico = 0;
    const tarefa = (valor: number) =>
      fila.rodar(async () => {
        ativos += 1;
        pico = Math.max(pico, ativos);
        await pausa(5);
        ativos -= 1;
        return valor;
      });
    const valores = await Promise.all([1, 2, 3, 4, 5, 6].map(tarefa));
    expect(pico).toBe(2);
    expect(valores).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("quem espera com prioridade maior passa na frente, sem cortar quem já começou", async () => {
    const fila = new Fila(1);
    let soltar: () => void = () => {};
    const trava = new Promise<void>((resolver) => {
      soltar = resolver;
    });
    const ordem: string[] = [];
    const livre = fila.rodar(async () => {
      ordem.push("livre");
      await trava;
    }, 0);
    const estudo = fila.rodar(async () => {
      ordem.push("estudo");
    }, 0);
    const tutor = fila.rodar(async () => {
      ordem.push("tutor");
    }, 2);
    soltar();
    await Promise.all([livre, estudo, tutor]);
    expect(ordem).toEqual(["livre", "tutor", "estudo"]);
  });

  it("tarefa que falha libera a vaga para a próxima", async () => {
    const fila = new Fila(1);
    const falha = fila.rodar(async () => {
      throw new Error("x");
    });
    const depois = fila.rodar(async () => "seguiu");
    await expect(falha).rejects.toThrow("x");
    await expect(depois).resolves.toBe("seguiu");
  });

  it("retira da espera uma chamada cancelada antes de ela ganhar vaga", async () => {
    const fila = new Fila(1);
    let liberar!: () => void;
    const trava = new Promise<void>((resolver) => { liberar = resolver; });
    const primeiro = fila.rodar(async () => { await trava; });
    const controle = new AbortController();
    let executou = false;
    const cancelado = fila.rodar(async () => { executou = true; }, 0, controle.signal);
    expect(fila.emEspera).toBe(1);
    controle.abort();
    await expect(cancelado).rejects.toBeInstanceOf(Cancelado);
    expect(fila.emEspera).toBe(0);
    liberar();
    await primeiro;
    expect(executou).toBe(false);
    await expect(fila.rodar(async () => "livre")).resolves.toBe("livre");
  });
});
