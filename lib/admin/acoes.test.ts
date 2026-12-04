import { describe, expect, it } from "vitest";
import { aplicarPessoa } from "./acoes";

describe("aplicar pessoa", () => {
  it("não deixa a pessoa pausar a própria conta", () => {
    const chamadas: string[] = [];
    const erro = aplicarPessoa(
      {
        definirPlano: () => chamadas.push("plano"),
        bloquear: () => chamadas.push("bloquear"),
      },
      "eu",
      "eu",
      { bloqueada: true, motivo: "teste" },
    );
    expect(erro).toBe("Você não pode bloquear a própria conta.");
    expect(chamadas).toEqual([]);
  });

  it("recusa um prazo absurdo e não grava a pausa", () => {
    const chamadas: string[] = [];
    const erro = aplicarPessoa(
      {
        definirPlano: () => chamadas.push("plano"),
        bloquear: () => chamadas.push("bloquear"),
      },
      "ana",
      "eu",
      { bloqueada: true, horas: 0 },
    );
    expect(erro).toMatch(/1 hora/);
    expect(chamadas).toEqual([]);
  });

  it("repassa o motivo e aceita o prazo que o painel manda como texto", () => {
    let extra: { motivo?: string; horas?: number | null } | undefined;
    const erro = aplicarPessoa(
      {
        definirPlano: () => {},
        bloquear: (_id, _bloqueada, _admin, recebido) => {
          extra = recebido;
        },
      },
      "ana",
      "eu",
      { bloqueada: true, motivo: "Fora do combinado", horas: "24" },
    );
    expect(erro).toBeNull();
    expect(extra).toEqual({ motivo: "Fora do combinado", horas: 24 });
  });

  it("não grava nada se o mesmo pedido mistura uma pausa válida com um plano desconhecido", () => {
    const chamadas: string[] = [];
    const erro = aplicarPessoa(
      {
        definirPlano: () => chamadas.push("plano"),
        bloquear: () => chamadas.push("bloquear"),
      },
      "ana",
      "eu",
      { bloqueada: true, horas: 2, motivo: "Fora do combinado", plano: "ouro" },
    );
    expect(erro).toBe("Plano desconhecido.");
    expect(chamadas).toEqual([]);
  });

  it("não troca o plano quando a extensão não cabe no Livre", () => {
    const chamadas: string[] = [];
    const erro = aplicarPessoa(
      {
        definirPlano: () => chamadas.push("plano"),
        bloquear: () => chamadas.push("bloquear"),
      },
      "ana",
      "eu",
      { plano: "livre", dias: 30 },
      "estudo",
    );
    expect(erro).toMatch(/Livre/);
    expect(chamadas).toEqual([]);
  });
});
