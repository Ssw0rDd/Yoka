import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DiarioArquivo } from "./arquivo";
import { DiarioRegistros } from "./registros";
import { registroDe } from "@/lib/admin/log";

process.env.AUTH_SECRET ??= "chave-de-teste-de-extras-e-nota";

async function comCaderno(teste: (diario: DiarioArquivo, arquivo: string) => Promise<void>) {
  const pasta = await mkdtemp(path.join(tmpdir(), "yoka-extras-"));
  const arquivo = path.join(pasta, "study.json");
  try {
    await teste(await DiarioArquivo.abrir(arquivo), arquivo);
  } finally {
    await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
}

describe("perguntas extras do dia", () => {
  it("somam à cota do plano só no dia de São Paulo em que foram dadas", async () => {
    await comCaderno(async (diario, arquivo) => {
      const conta = await diario.criarContaConfirmada("Ana", "ana@example.test", "senha-segura-1");
      if (!conta.ok) throw new Error("conta");
      const hoje = Date.parse("2026-12-04T15:00:00.000Z");
      const amanha = Date.parse("2026-12-05T15:00:00.000Z");
      // Plano Livre: 3 perguntas por dia.
      for (let i = 0; i < 3; i += 1) expect(diario.reservarPergunta(conta.id, hoje)).toBe(true);
      expect(diario.reservarPergunta(conta.id, hoje)).toBe(false);
      expect(diario.concederExtras(conta.id, 2, "dona", hoje)).toBeNull();
      expect(diario.extrasHoje(conta.id, hoje)).toBe(2);
      expect(diario.restantes(conta.id, hoje)).toBe(2);
      expect(diario.reservarPergunta(conta.id, hoje)).toBe(true);
      expect(diario.listarPessoas(hoje).find((item) => item.id === conta.id)).toMatchObject({ usadasHoje: 4, tetoHoje: 5 });
      // Zerar a cota não leva as extras embora.
      diario.zerarCota(conta.id, "dona");
      expect(diario.extrasHoje(conta.id, hoje)).toBe(2);
      expect(diario.extrasHoje(conta.id, amanha)).toBe(0);
      expect(diario.restantes(conta.id, amanha)).toBe(3);
      const auditoria = diario.consultarAuditoria().find((item) => item.acao === "extras");
      expect(auditoria).toMatchObject({ adminId: "dona", alvo: `${conta.id}:2` });
      await diario.garantirGravado();
      const reaberto = await DiarioArquivo.abrir(arquivo);
      expect(reaberto.extrasHoje(conta.id, hoje)).toBe(2);
    });
  });

  it("recusa passar de 500 extras no dia e pessoa inexistente", async () => {
    await comCaderno(async (diario) => {
      const conta = await diario.criarContaConfirmada("Ana", "ana@example.test", "senha-segura-1");
      if (!conta.ok) throw new Error("conta");
      expect(diario.concederExtras("ninguem", 1, "dona")).toBe("Pessoa não encontrada.");
      for (let i = 0; i < 5; i += 1) expect(diario.concederExtras(conta.id, 100, "dona")).toBeNull();
      expect(diario.concederExtras(conta.id, 1, "dona")).toMatch(/500/);
      expect(diario.extrasHoje(conta.id)).toBe(500);
    });
  });
});

describe("nota interna no caderno", () => {
  it("grava, apaga, audita sem o texto e some quando a conta é excluída", async () => {
    await comCaderno(async (diario, arquivo) => {
      const conta = await diario.criarContaConfirmada("Ana", "ana@example.test", "senha-segura-1");
      if (!conta.ok) throw new Error("conta");
      const nota = diario.definirNota(conta.id, "Pediu reembolso", "dona");
      expect(nota).toMatchObject({ texto: "Pediu reembolso", adminId: "dona" });
      expect(diario.consultarAuditoria()[0]).toMatchObject({ acao: "nota", alvo: `${conta.id}:editada` });
      expect(JSON.stringify(diario.consultarAuditoria())).not.toContain("reembolso");
      // A pessoa não carrega a nota: nada dela vaza pelas listas de pessoa.
      expect(JSON.stringify(diario.pessoaExistente(conta.id))).not.toContain("reembolso");
      await diario.garantirGravado();
      expect((await DiarioArquivo.abrir(arquivo)).notaDe(conta.id)?.texto).toBe("Pediu reembolso");

      // Reverter volta a nota anterior.
      const desfazer = diario.prepararReversao(conta.id);
      diario.definirNota(conta.id, "", "dona");
      expect(diario.notaDe(conta.id)).toBeNull();
      desfazer();
      expect(diario.notaDe(conta.id)?.texto).toBe("Pediu reembolso");

      await diario.excluirUsuario(conta.id);
      expect(diario.notaDe(conta.id)).toBeNull();
      expect((await DiarioArquivo.abrir(arquivo)).notaDe(conta.id)).toBeNull();
    });
  });

  it("redefinição pela equipe só para conta com senha, anotada na auditoria", async () => {
    await comCaderno(async (diario) => {
      const conta = await diario.criarContaConfirmada("Ana", "ana@example.test", "senha-segura-1");
      if (!conta.ok) throw new Error("conta");
      await diario.garantirPessoaConfirmada({ id: "google-1", email: "g@example.test", nome: "Gui", origem: "google" });
      expect(diario.temSenha(conta.id)).toBe(true);
      expect(diario.temSenha("google-1")).toBe(false);
      expect(diario.pedirResetPeloAdmin("google-1", "dona")).toBeNull();
      const pedido = diario.pedirResetPeloAdmin(conta.id, "dona");
      expect(pedido?.email).toBe("ana@example.test");
      expect(diario.consultarAuditoria()[0]).toMatchObject({ acao: "reset-senha", alvo: conta.id });
      // O token do admin serve no fluxo normal de troca de senha.
      expect(await diario.consumirReset(pedido!.token, "senha-nova-123")).toBe(true);
      // A primeira entrada com Google conta como cadastro.
      expect(diario.consultarRegistros().some((item) => item.tipo === "cadastro" && item.userId === "google-1")).toBe(true);
    });
  });
});

describe("registros por intervalo", () => {
  it("acha o começo com busca binária e mantém a ordem", () => {
    const base = Date.parse("2026-12-01T00:00:00.000Z");
    const itens = Array.from({ length: 50 }, (_, i) => registroDe("login", `n${i}`, base + i * 3_600_000));
    const registros = new DiarioRegistros(path.join(tmpdir(), "nao-grava.registros"), itens, 0, { agora: () => base + 60 * 3_600_000 });
    expect(registros.desde(base + 10 * 3_600_000).map((item) => item.detalhe)[0]).toBe("n10");
    expect(registros.desde(base + 10 * 3_600_000 + 1)).toHaveLength(39);
    expect(registros.desde(0)).toHaveLength(50);
    expect(registros.desde(base + 99 * 3_600_000)).toHaveLength(0);
    expect(registros.maisAntigo()?.detalhe).toBe("n0");
  });
});
