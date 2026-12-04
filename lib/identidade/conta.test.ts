import { describe, expect, it, vi } from "vitest";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { DiarioArquivo } from "@/lib/diario/arquivo";
import { confereSenha, gerarSenha } from "./senha";
import * as senhas from "./senha";

process.env.AUTH_SECRET ??= "chave-de-teste-das-contas";

describe("senha", () => {
  it("confere a senha certa e recusa a errada", async () => {
    const guardada = await gerarSenha("senha-segura");
    expect(await confereSenha("senha-segura", guardada)).toBe(true);
    expect(await confereSenha("outra", guardada)).toBe(false);
    expect(guardada).not.toContain("senha-segura");
  });

  it("calcula o hash sem bloquear outras tarefas do servidor", async () => {
    const eventos: string[] = [];
    const hash = Promise.resolve(gerarSenha("senha-segura")).then(() => { eventos.push("hash"); });
    await new Promise<void>((resolver) => setImmediate(resolver));
    expect(eventos).toEqual([]);
    await hash;
  });
});

describe("contas", () => {
  it("a conferência da senha não bloqueia outras requisições enquanto calcula o hash", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "yoka-acesso-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    const criada = await diario.criarContaConfirmada("Ana", "ana@exemplo.com", "senha-segura");
    if (!criada.ok) throw new Error("Conta de teste ausente");

    const eventos: string[] = [];
    const outraRequisicao = new Promise<void>((resolver) => setImmediate(() => {
      eventos.push("outra-requisicao");
      resolver();
    }));
    const login = Promise.resolve(diario.autenticar("ana@exemplo.com", "senha-segura")).then((conta) => {
      eventos.push("login");
      expect(conta?.id).toBe(criada.id);
    });
    await Promise.all([outraRequisicao, login]);
    expect(eventos[0]).toBe("outra-requisicao");
  });

  it("recusa rapidamente tentativas acima da capacidade de hash", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "yoka-limite-hash-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    const admitidas = Promise.all(Array.from({ length: 16 }, () => diario.autenticar("inexistente@exemplo.com", "senha-errada")));
    let respondeu = false;
    const excedente = diario.autenticar("outra@exemplo.com", "senha-errada").then((conta) => {
      expect(conta).toBeNull();
      respondeu = true;
    });
    await new Promise<void>((resolver) => setImmediate(resolver));
    expect(respondeu).toBe(true);
    await Promise.all([admitidas, excedente]);
  });

  it("não autentica uma conta excluída durante a conferência da senha", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "yoka-exclusao-login-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    const criada = await diario.criarContaConfirmada("Ana", "ana@exemplo.com", "senha-segura");
    if (!criada.ok) throw new Error("Conta de teste ausente");
    await diario.gravado();

    let terminarConferencia!: (confere: boolean) => void;
    const conferencia = new Promise<boolean>((resolver) => { terminarConferencia = resolver; });
    const conferir = vi.spyOn(senhas, "confereSenha").mockImplementation(() => conferencia);
    try {
      const login = diario.autenticar("ana@exemplo.com", "senha-segura");
      expect(conferir).toHaveBeenCalledOnce();
      const exclusao = diario.excluirUsuario(criada.id);
      terminarConferencia(true);
      await expect(login).resolves.toBeNull();
      await exclusao;
    } finally {
      conferir.mockRestore();
    }
  });

  it("permite novo login se a exclusão falhar", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "yoka-exclusao-falha-login-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    const criada = await diario.criarContaConfirmada("Ana", "ana@exemplo.com", "senha-segura");
    if (!criada.ok) throw new Error("Conta de teste ausente");

    const estado = diario as unknown as { gravarEstado: () => Promise<void> };
    const gravar = vi.spyOn(estado, "gravarEstado").mockRejectedValueOnce(new Error("disco"));
    try {
      await expect(diario.excluirUsuario(criada.id)).rejects.toThrow("disco");
    } finally {
      gravar.mockRestore();
    }
    expect((await diario.autenticar("ana@exemplo.com", "senha-segura"))?.id).toBe(criada.id);
  });

  it("cada conta vê só os próprios chats, e a senha não vai para o arquivo em claro", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "yoka-conta-"));
    const arquivo = path.join(pasta, "study.json");
    const diario = await DiarioArquivo.abrir(arquivo);
    const ana = await diario.criarContaConfirmada("Ana", "Ana@Exemplo.com", "senha-segura");
    const bia = await diario.criarContaConfirmada("Bia", "bia@exemplo.com", "outra-senha");
    expect(ana.ok && bia.ok).toBe(true);
    if (!ana.ok || !bia.ok) return;
    expect(await diario.criarContaConfirmada("Outra", "ana@exemplo.com", "senha-segura")).toEqual({ ok: false, motivo: "existe" });
    expect((await diario.autenticar("ana@exemplo.com", "senha-segura"))?.id).toBe(ana.id);
    expect(await diario.autenticar("ana@exemplo.com", "errada")).toBeNull();
    expect(await diario.autenticar("ninguem@exemplo.com", "senha-segura")).toBeNull();

    const chat = diario.criar(ana.id);
    diario.gravar(ana.id, { ...chat, title: "Química da Ana" });
    expect(diario.listar(bia.id)).toEqual([]);
    expect(diario.ler(bia.id, chat.id)).toBeNull();

    await diario.gravado();
    const cru = (await readFile(arquivo)).toString("utf8");
    expect(cru).not.toContain("senha-segura");
    expect(cru).not.toContain("Química da Ana");
  });
});
