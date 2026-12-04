import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import "../test-loader.mjs";

process.env.DATA_KEY = Buffer.alloc(32, 7).toString("base64");
const { diarioAtual } = await import("./arquivo.ts");

test("aberturas simultâneas compartilham o mesmo diário", async () => {
  const anterior = process.cwd();
  const dir = await mkdtemp(path.join(os.tmpdir(), "yoka-abertura-"));
  try {
    process.chdir(dir);
    const [primeiro, segundo] = await Promise.all([diarioAtual(), diarioAtual()]);
    assert.equal(primeiro, segundo);
    primeiro.criar("aluno");
    assert.equal(segundo.listar("aluno").length, 1);
    await primeiro.gravado();
  } finally {
    process.chdir(anterior);
    await rm(dir, { recursive: true, force: true });
  }
});
