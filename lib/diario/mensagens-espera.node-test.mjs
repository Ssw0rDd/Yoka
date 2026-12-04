import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import "../test-loader.mjs";

process.env.DATA_KEY = Buffer.alloc(32, 7).toString("base64");
const { DiarioArquivo } = await import("./arquivo.ts");

test("admin salva mensagens de espera e elas sobrevivem à reabertura", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "yoka-espera-"));
  try {
    const arquivo = path.join(dir, "study.json");
    const diario = await DiarioArquivo.abrir(arquivo);
    assert.deepEqual(diario.mensagensEsperaAtuais(), {});
    assert.equal(diario.definirMensagensEspera({ fala: "Estou preparando a resposta", voz: "Já ouvi você" }, "admin"), true);
    await diario.gravado();

    const reaberto = await DiarioArquivo.abrir(arquivo);
    assert.deepEqual(reaberto.mensagensEsperaAtuais(), { fala: "Estou preparando a resposta", voz: "Já ouvi você" });
    assert.equal(reaberto.definirMensagensEspera({ fala: "<script>alert(1)</script>" }, "admin"), false);
    assert.equal(reaberto.mensagensEsperaAtuais().fala, "Estou preparando a resposta");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
