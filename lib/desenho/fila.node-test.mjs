import assert from "node:assert/strict";
import test from "node:test";
import { gravarEmOrdem } from "./fila.ts";

test("gravações do mesmo desenho chegam ao servidor na ordem das mudanças", async () => {
  let liberarPrimeira;
  const chamadas = [];
  const salvar = async (tracos) => {
    chamadas.push(tracos);
    if (tracos === "primeiro") await new Promise((resolver) => { liberarPrimeira = resolver; });
  };
  const primeira = gravarEmOrdem("chat:prova", "primeiro", salvar);
  const segunda = gravarEmOrdem("chat:prova", "segundo", salvar);
  assert.deepEqual(chamadas, ["primeiro"]);
  liberarPrimeira();
  await Promise.all([primeira, segunda]);
  assert.deepEqual(chamadas, ["primeiro", "segundo"]);
});

test("uma falha anterior não impede o próximo desenho de ser salvo", async () => {
  const chamadas = [];
  const salvar = async (tracos) => {
    chamadas.push(tracos);
    if (tracos === "falhou") throw new Error("rede");
  };
  const primeira = gravarEmOrdem("chat:mapa", "falhou", salvar);
  const segunda = gravarEmOrdem("chat:mapa", "novo", salvar);
  await assert.rejects(primeira, /rede/);
  await segunda;
  assert.deepEqual(chamadas, ["falhou", "novo"]);
});
