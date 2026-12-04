import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DiarioArquivo } from "@/lib/diario/arquivo";

process.env.AUTH_SECRET ??= "chave-de-teste-do-bloqueio";

describe("bloqueio", () => {
  it("guarda motivo e prazo, mantém a sessão e libera quando o prazo acaba", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "yoka-bloqueio-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    const conta = await diario.criarContaConfirmada("Ana", "ana@exemplo.com", "senha-segura");
    if (!conta.ok) throw new Error("conta");
    const epoca = diario.epocaSessao(conta.id);
    const agora = Date.parse("2026-10-18T12:00:00.000Z");

    diario.bloquear(conta.id, true, "admin", {
      motivo: "<b>Combinado</b> fora do estudo",
      ate: "2026-10-18T18:00:00.000Z",
      agora,
    });

    expect(diario.epocaSessao(conta.id)).toBe(epoca);
    expect(diario.sessaoValida(conta.id, epoca)).toBe(true);
    expect((await diario.autenticar("ana@exemplo.com", "senha-segura"))?.id).toBe(conta.id);
    expect(diario.bloqueioDe(conta.id, agora)).toEqual({
      motivo: "Combinado fora do estudo",
      ate: "2026-10-18T18:00:00.000Z",
    });
    expect(diario.bloqueioDe(conta.id, Date.parse("2026-10-18T18:00:00.000Z"))).toBeNull();
    expect((await diario.autenticar("ana@exemplo.com", "senha-segura"))?.id).toBe(conta.id);
  });

  it("sem prazo continua bloqueada até a equipe soltar", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "yoka-bloqueio-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    const conta = await diario.criarContaConfirmada("Bia", "bia@exemplo.com", "senha-segura");
    if (!conta.ok) throw new Error("conta");
    diario.bloquear(conta.id, true, "admin", { motivo: "x".repeat(400) });
    expect(diario.bloqueioDe(conta.id)?.motivo).toHaveLength(180);
    expect(diario.bloqueioDe(conta.id)?.ate).toBeNull();
    diario.bloquear(conta.id, false, "admin");
    expect(diario.bloqueioDe(conta.id)).toBeNull();
  });

  it("uma data ilegível não libera a conta nem quebra a tela", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "yoka-bloqueio-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    const conta = await diario.criarContaConfirmada("Caio", "caio@exemplo.com", "senha-segura");
    if (!conta.ok) throw new Error("conta");
    diario.bloquear(conta.id, true, "admin", { motivo: "ok", ate: "nao-e-data" });
    expect(diario.bloqueioDe(conta.id)).toEqual({ motivo: "ok", ate: "nao-e-data" });
    expect(diario.sessaoValida(conta.id, diario.epocaSessao(conta.id))).toBe(true);
  });

  it("desfaz a pausa quando a gravação não entra", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "yoka-bloqueio-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    const conta = await diario.criarContaConfirmada("Dora", "dora@exemplo.com", "senha-segura");
    if (!conta.ok) throw new Error("conta");
    const desfazer = diario.prepararReversao(conta.id);
    diario.bloquear(conta.id, true, "admin", { motivo: "Fora do combinado", horas: 2 });
    expect(diario.bloqueioDe(conta.id)?.motivo).toBe("Fora do combinado");
    desfazer();
    expect(diario.bloqueioDe(conta.id)).toBeNull();
    expect(diario.listarAuditoria().some((item) => item.acao === "bloquear")).toBe(false);
  });

  it("a lista do admin solta a pausa quando o prazo já passou", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "yoka-bloqueio-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    const conta = await diario.criarContaConfirmada("Eva", "eva@exemplo.com", "senha-segura");
    if (!conta.ok) throw new Error("conta");
    const agora = Date.parse("2026-10-18T12:00:00.000Z");
    diario.bloquear(conta.id, true, "admin", { motivo: "Até de noite", ate: "2026-10-18T18:00:00.000Z", agora });

    const durante = diario.listarPessoas(agora).find((pessoa) => pessoa.id === conta.id);
    expect(durante?.bloqueada).toBe(true);
    expect(durante?.bloqueadaAte).toBe("2026-10-18T18:00:00.000Z");

    const depois = diario.listarPessoas(Date.parse("2026-10-18T18:00:00.000Z")).find((pessoa) => pessoa.id === conta.id);
    expect(depois?.bloqueada).toBe(false);
    expect(depois?.motivoBloqueio).toBeNull();
    expect(depois?.bloqueadaAte).toBeNull();
    expect(diario.visao().bloqueadas).toBe(0);
  });
});
