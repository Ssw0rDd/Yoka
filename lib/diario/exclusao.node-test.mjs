import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import "../test-loader.mjs";

process.env.DATA_KEY = Buffer.alloc(32, 7).toString("base64");
const { DiarioArquivo } = await import("./arquivo.ts");

test("excluir conta remove apenas os dados do dono e revoga sessões antigas", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "yoka-exclusao-"));
  const arquivo = path.join(dir, "study.json");
  try {
    const diario = await DiarioArquivo.abrir(arquivo);
    const meu = diario.criar("dono");
    const outro = diario.criar("vizinho");
    diario.garantirPessoa({ id: "dono", email: "dono@example.org", nome: "Aluno", origem: "google" });
    diario.garantirPessoa({ id: "vizinho", email: "vizinho@example.org", origem: "google" });
    diario.definirPlano("dono", "tutor", new Date(Date.now() + 86_400_000).toISOString(), "vizinho");
    diario.reservarPergunta("dono");
    diario.guardarCheckout({ id: "pago", chave: "chave-pago", userId: "dono", plano: "foco", valorCentavos: 1000, criadoEm: new Date().toISOString() });
    assert.equal(diario.promover(["pago"], "evento-pago", 1000), "promovido");
    diario.guardarCheckout({ id: "pendente", chave: "chave-pendente", userId: "dono", plano: "foco", valorCentavos: 1000, criadoEm: new Date().toISOString() });
    diario.gravarPerfil("dono", { ...diario.lerPerfil("dono"), nome: "Aluno" });
    await diario.gravado();

    await diario.excluirUsuario("dono");

    const reaberto = await DiarioArquivo.abrir(arquivo);
    assert.equal(reaberto.ler("dono", meu.id), null);
    assert.ok(reaberto.ler("vizinho", outro.id));
    assert.equal(reaberto.lerPerfil("dono").nome, "");
    assert.equal(reaberto.pessoaExistente("dono"), null);
    assert.ok(reaberto.pessoaExistente("vizinho"));
    assert.equal(reaberto.checkoutDe("pendente"), null);
    assert.equal(reaberto.listarPagamentos().some((item) => item.userId === "dono"), false);
    assert.equal(reaberto.listarAuditoria().some((item) => item.adminId === "dono" || item.alvo === "dono"), false);
    assert.equal(reaberto.sessaoValida("dono", 0), false);
    assert.equal(reaberto.sessaoValida("dono", 1), true);
    reaberto.garantirPessoa({ id: "dono", email: "dono@example.org", origem: "google" });
    assert.equal(reaberto.planoDe("dono").id, "livre");
    await reaberto.gravado();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
