import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DiarioArquivo } from "@/lib/diario/arquivo";

process.env.AUTH_SECRET ??= "chave-de-teste-do-reset";

describe("reset no caderno", () => {
  it("consome o mesmo token só uma vez com trocas simultâneas", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "yoka-reset-duplo-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    await diario.criarContaConfirmada("Ana", "ana@exemplo.com", "senha-antiga");
    const token = diario.pedirReset("ana@exemplo.com")!;
    const resultados = await Promise.all([
      diario.consumirReset(token, "primeira-senha"),
      diario.consumirReset(token, "segunda-senha"),
    ]);
    expect(resultados.filter(Boolean)).toHaveLength(1);
  });

  it("recusa token substituído enquanto o hash está em andamento", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "yoka-reset-substituido-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    await diario.criarContaConfirmada("Ana", "ana@exemplo.com", "senha-antiga");
    const token = diario.pedirReset("ana@exemplo.com")!;
    const troca = diario.consumirReset(token, "primeira-senha");
    const novo = diario.pedirReset("ana@exemplo.com")!;
    expect(await troca).toBe(false);
    expect(await diario.consumirReset(novo, "segunda-senha")).toBe(true);
  });
  it("troca a senha uma vez e derruba a sessão antiga", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "yoka-reset-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    const conta = await diario.criarContaConfirmada("Ana", "ana@exemplo.com", "senha-antiga");
    if (!conta.ok) throw new Error("conta");
    const epoca = diario.epocaSessao(conta.id);
    const token = diario.pedirReset("ana@exemplo.com");
    expect(token).toBeTruthy();
    expect(diario.pedirReset("ninguem@exemplo.com")).toBeNull();
    expect(await diario.consumirReset(token!, "senha-nova-ok")).toBe(true);
    expect(await diario.consumirReset(token!, "outra-senha-1")).toBe(false);
    expect(await diario.autenticar("ana@exemplo.com", "senha-antiga")).toBeNull();
    expect((await diario.autenticar("ana@exemplo.com", "senha-nova-ok"))?.id).toBe(conta.id);
    expect(diario.sessaoValida(conta.id, epoca)).toBe(false);
  });

  it("recusa troca após exclusão da conta durante o hash", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "yoka-reset-exclusao-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    const conta = await diario.criarContaConfirmada("Ana", "ana@exemplo.com", "senha-antiga");
    if (!conta.ok) throw new Error("conta");
    const token = diario.pedirReset("ana@exemplo.com")!;
    const troca = diario.consumirReset(token, "senha-nova-ok");
    await diario.excluirUsuario(conta.id);
    expect(await troca).toBe(false);
    expect(await diario.autenticar("ana@exemplo.com", "senha-nova-ok")).toBeNull();
  });
});
