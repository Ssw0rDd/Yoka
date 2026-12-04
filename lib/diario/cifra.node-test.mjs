import assert from "node:assert/strict";
import test from "node:test";
import { chaveDosDados, cifrar, decifrar } from "./cifra.ts";

test("caderno recusa gravação sem uma chave configurada", () => {
  const antigaChave = process.env.DATA_KEY;
  const antigoSegredo = process.env.AUTH_SECRET;
  try {
    delete process.env.DATA_KEY;
    delete process.env.AUTH_SECRET;
    assert.throws(() => chaveDosDados(), /DATA_KEY ou AUTH_SECRET/);
    process.env.DATA_KEY = Buffer.alloc(32, 9).toString("base64");
    const arquivo = cifrar("resumo privado");
    assert.equal(decifrar(arquivo), "resumo privado");
  } finally {
    if (antigaChave === undefined) delete process.env.DATA_KEY;
    else process.env.DATA_KEY = antigaChave;
    if (antigoSegredo === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = antigoSegredo;
  }
});
