import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, contexto, proximo) {
    if (specifier.startsWith("@/")) {
      const caminho = new URL(`../../${specifier.slice(2)}.ts`, import.meta.url);
      return proximo(caminho.href, contexto);
    }
    return proximo(specifier, contexto);
  },
});

const { api } = await import("./api.ts");

test("o upload mantém nome e MIME de WAV e WebM", async () => {
  const fetchOriginal = globalThis.fetch;
  try {
    for (const [tipo, nome] of [["audio/wav", "fala.wav"], ["audio/webm", "fala.webm"]]) {
      globalThis.fetch = async (_url, init) => {
        const arquivo = init.body.get("audio");
        assert.equal(arquivo.name, nome);
        assert.equal(arquivo.type, tipo);
        return Response.json({ texto: "ouvido" });
      };
      assert.deepEqual(await api.transcrever(new Blob(["som"], { type: tipo })), { texto: "ouvido" });
    }
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});

test("turno em fluxo entrega prévia sem mostrar JSON e confirma o chat ao final", async () => {
  const fetchOriginal = globalThis.fetch;
  const vistos = [];
  try {
    globalThis.fetch = async (_url, init) => {
      assert.equal(init.headers.Accept, "application/x-ndjson");
      const codificador = new TextEncoder();
      return new Response(new ReadableStream({
        start(controle) {
          controle.enqueue(codificador.encode('{"type":"start"}\n{"type":"pre'));
          controle.enqueue(codificador.encode('view","text":"Primeiro passo"}\n{"type":"final","chat":{"id":"c1"}}\n'));
          controle.close();
        },
      }), { headers: { "Content-Type": "application/x-ndjson" } });
    };
    const { chat } = await api.turno("c1", { type: "fala", text: "frações" }, undefined, (texto) => vistos.push(texto));
    assert.equal(chat.id, "c1");
    assert.deepEqual(vistos, ["Primeiro passo"]);
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});

test("erro após prévia descarta o rascunho e preserva o código da API", async () => {
  const fetchOriginal = globalThis.fetch;
  const vistos = [];
  try {
    globalThis.fetch = async () => new Response(
      '{"type":"preview","text":"Provisório"}\n{"type":"error","status":503,"error":{"code":"INTERNO","message":"Não salvei."}}\n',
      { headers: { "Content-Type": "application/x-ndjson" } },
    );
    await assert.rejects(
      api.turno("c1", { type: "fala", text: "frações" }, undefined, (texto) => vistos.push(texto)),
      { codigo: "INTERNO", status: 503 },
    );
    assert.deepEqual(vistos, ["Provisório", ""]);
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});

test("bloqueio recebido no fluxo entrega os detalhes à tela", async () => {
  const fetchOriginal = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(
      '{"type":"error","status":403,"error":{"code":"BLOQUEIO","message":"Conta pausada.","motivo":"revisão","ate":null}}\n',
      { headers: { "Content-Type": "application/x-ndjson" } },
    );
    await assert.rejects(
      api.turno("c1", { type: "fala", text: "frações" }, undefined, () => {}),
      { codigo: "BLOQUEIO", pausa: { motivo: "revisão", ate: null } },
    );
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});

test("fluxo malformado remove a prévia e informa erro de formato", async () => {
  const fetchOriginal = globalThis.fetch;
  const vistos = [];
  try {
    globalThis.fetch = async () => new Response(
      '{"type":"preview","text":"Parcial"}\n{inválido}\n',
      { headers: { "Content-Type": "application/x-ndjson" } },
    );
    await assert.rejects(
      api.turno("c1", { type: "fala", text: "frações" }, undefined, (texto) => vistos.push(texto)),
      { codigo: "INTERNO", status: 502 },
    );
    assert.deepEqual(vistos, ["Parcial", ""]);
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});
