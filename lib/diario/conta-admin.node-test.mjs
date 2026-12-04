import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import "../test-loader.mjs";

process.env.DATA_KEY = Buffer.alloc(32, 7).toString("base64");
const { DiarioArquivo } = await import("./arquivo.ts");

test("cadastro local não reserva identidade de administrador pelo e-mail", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "yoka-admin-conta-"));
  const anterior = process.env.ADMIN_EMAILS;
  try {
    process.env.ADMIN_EMAILS = "admin@example.org";
    const diario = await DiarioArquivo.abrir(path.join(dir, "study.json"));
    assert.deepEqual(await diario.criarContaConfirmada("Pessoa", "admin@example.org", "senha-forte-123"), { ok: false, motivo: "existe" });
    assert.equal((await diario.criarContaConfirmada("Pessoa", "aluno@example.org", "senha-forte-123")).ok, true);
    await diario.gravado();
  } finally {
    if (anterior === undefined) delete process.env.ADMIN_EMAILS;
    else process.env.ADMIN_EMAILS = anterior;
    await rm(dir, { recursive: true, force: true });
  }
});
