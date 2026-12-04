import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import "../test-loader.mjs";

process.env.DATA_KEY = Buffer.alloc(32, 9).toString("base64");
const { DiarioArquivo } = await import("./arquivo.ts");

test("admin grava indicador e animação com padrão para cadernos antigos", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "yoka-atividade-"));
  try {
    const arquivo = path.join(dir, "study.json");
    const diario = await DiarioArquivo.abrir(arquivo);
    assert.deepEqual(diario.atividadeVisualAtual(), { indicador: "barras", movimento: "padrao" });
    assert.equal(diario.definirAtividadeVisual({ indicador: "pontos", movimento: "suave" }, "admin"), true);
    await diario.gravado();
    const reaberto = await DiarioArquivo.abrir(arquivo);
    assert.deepEqual(reaberto.atividadeVisualAtual(), { indicador: "pontos", movimento: "suave" });
    assert.equal(reaberto.definirAtividadeVisual({ indicador: "invalido", movimento: "sem" }, "admin"), false);
    assert.deepEqual(reaberto.atividadeVisualAtual(), { indicador: "pontos", movimento: "suave" });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
