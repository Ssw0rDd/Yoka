import assert from "node:assert/strict";
import test from "node:test";
import { transmitirTurno } from "./fluxo.ts";

test("envia progresso e só confirma o chat após a resposta gravada", async () => {
  const resposta = transmitirTurno(async (_signal, publicar) => {
    publicar("Uma parte de duas");
    return Response.json({ chat: { id: "c1" } });
  }, new AbortController().signal);
  assert.match(resposta.headers.get("content-type"), /application\/x-ndjson/);
  const eventos = (await resposta.text()).trim().split("\n").map(JSON.parse);
  assert.deepEqual(eventos, [
    { type: "start" },
    { type: "preview", text: "Uma parte de duas" },
    { type: "final", chat: { id: "c1" } },
  ]);
});

test("falha de persistência encerra com erro, sem evento final", async () => {
  const resposta = transmitirTurno(async (_signal, publicar) => {
    publicar("Resposta provisória");
    return Response.json({ error: { code: "INTERNO", message: "Não salvei." } }, { status: 503 });
  }, new AbortController().signal);
  const eventos = (await resposta.text()).trim().split("\n").map(JSON.parse);
  assert.equal(eventos.at(-1).type, "error");
  assert.equal(eventos.at(-1).status, 503);
  assert.ok(!eventos.some((evento) => evento.type === "final"));
});

test("cancelamento conserva o código esperado pelo cliente", async () => {
  const resposta = transmitirTurno(async () => new Response(null, { status: 499 }), new AbortController().signal);
  const eventos = (await resposta.text()).trim().split("\n").map(JSON.parse);
  assert.deepEqual(eventos.at(-1), { type: "error", status: 499, error: { code: "CANCELADO", message: "" } });
});

test("bloqueio preserva motivo e prazo para a tela da conta", async () => {
  const resposta = transmitirTurno(async () => Response.json({
    error: { code: "BLOQUEIO", message: "Conta pausada.", motivo: "revisão", ate: null },
  }, { status: 403 }), new AbortController().signal);
  const eventos = (await resposta.text()).trim().split("\n").map(JSON.parse);
  assert.deepEqual(eventos.at(-1).error, { code: "BLOQUEIO", message: "Conta pausada.", motivo: "revisão", ate: null });
});

test("fechar o fluxo cancela o processamento do servidor", async () => {
  let cancelado = false;
  const resposta = transmitirTurno((signal) => new Promise((resolver) => {
    signal.addEventListener("abort", () => {
      cancelado = true;
      resolver(new Response(null, { status: 499 }));
    }, { once: true });
  }), new AbortController().signal);
  const leitor = resposta.body.getReader();
  await leitor.read();
  await leitor.cancel();
  assert.equal(cancelado, true);
});
