import { describe, expect, it } from "vitest";
import { Cancelado } from "./cancelamento";
import { chamadaLocal } from "./local";

const mensagens = [
  { role: "system" as const, content: "Função: escrita" },
  { role: "user" as const, content: "<aluno>fotossíntese</aluno>" },
];

describe("chamada local", () => {
  it("mantém a aula curta quando ninguém cancelou", async () => {
    const texto = await chamadaLocal("local", mensagens, { signal: new AbortController().signal });
    expect(texto).toContain("Sem a Kafox");
    expect(texto).toContain("fotossíntese");
  });

  it("sai com cancelado se o sinal abortar antes da resposta", async () => {
    const controle = new AbortController();
    const resposta = chamadaLocal("local", mensagens, { signal: controle.signal });
    controle.abort();
    await expect(resposta).rejects.toBeInstanceOf(Cancelado);
  });
});
