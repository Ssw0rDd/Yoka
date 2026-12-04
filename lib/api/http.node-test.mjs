import assert from "node:assert/strict";
import test from "node:test";
import { corpoComTeto } from "./http.ts";

function pedidoEmPartes(partes) {
  const fila = [...partes];
  return new Request("https://yoka.test/api/voz/falar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: new ReadableStream({
      pull(controle) {
        const parte = fila.shift();
        if (parte) controle.enqueue(new TextEncoder().encode(parte));
        else controle.close();
      },
    }),
    duplex: "half",
  });
}

test("recusa corpo acima do teto mesmo sem Content-Length", async () => {
  const pedido = pedidoEmPartes(["1234", "5678"]);
  assert.equal(pedido.headers.has("content-length"), false);
  assert.equal(await corpoComTeto(pedido, 6), null);
});

test("corpo dentro do teto ainda pode ser interpretado como JSON", async () => {
  const pedido = pedidoEmPartes(['{"texto":"oi"}']);
  const limitado = await corpoComTeto(pedido, 20);
  assert.deepEqual(await limitado?.json(), { texto: "oi" });
});

test("multipart dentro do teto preserva arquivo e boundary", async () => {
  const dados = new FormData();
  dados.set("audio", new File(["fala curta"], "fala.webm", { type: "audio/webm" }));
  const pedido = new Request("https://yoka.test/api/voz/transcrever", { method: "POST", body: dados });
  const limitado = await corpoComTeto(pedido, 1_024);
  const arquivo = (await limitado?.formData())?.get("audio");
  assert.equal(arquivo instanceof File, true);
  assert.equal(await arquivo.text(), "fala curta");
});
