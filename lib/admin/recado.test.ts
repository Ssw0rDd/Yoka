import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DiarioArquivo } from "@/lib/diario/arquivo";

process.env.AUTH_SECRET ??= "chave-de-teste-do-recado";

describe("recado e sessão no caderno", () => {
  it("o recado vale para aquela pessoa e a sessão cai ao revogar", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "yoka-recado-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    const conta = await diario.criarContaConfirmada("Ana", "ana@exemplo.com", "senha-segura");
    if (!conta.ok) throw new Error("conta");
    const epoca = diario.epocaSessao(conta.id);
    const recado = diario.publicarRecado(conta.id, "Revise células hoje", 24, "urgente", "admin");
    expect(recado?.nivel).toBe("urgente");
    expect(diario.recadoDe(conta.id)?.texto).toBe("Revise células hoje");
    expect(diario.revogarSessao(conta.id, "admin")).toBe(true);
    expect(diario.sessaoValida(conta.id, epoca)).toBe(false);
    expect(diario.revogarSessao("admin", "admin")).toBe(false);
  });
});
