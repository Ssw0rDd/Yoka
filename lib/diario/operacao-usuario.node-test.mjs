import test from "node:test";
import assert from "node:assert/strict";
import { operacaoDoUsuario } from "./operacao-usuario.ts";

test("exclusão espera upload em curso e impede gravação tardia", async () => {
  const ordem = [];
  let liberarUpload;
  const espera = new Promise((resolver) => { liberarUpload = resolver; });
  const upload = operacaoDoUsuario("aluno", async () => {
    ordem.push("upload início");
    await espera;
    ordem.push("upload fim");
  });
  const exclusao = operacaoDoUsuario("aluno", async () => { ordem.push("exclusão"); });
  await Promise.resolve();
  assert.deepEqual(ordem, ["upload início"]);
  liberarUpload();
  await Promise.all([upload, exclusao]);
  assert.deepEqual(ordem, ["upload início", "upload fim", "exclusão"]);
});
