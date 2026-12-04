import assert from "node:assert/strict";
import test from "node:test";
import { limparPlayground, limparFigura } from "./artefato.ts";

test("playground recusa recursos externos disfarçados como entidades HTML", () => {
  assert.equal(limparPlayground({ title: "Teste", html: '<img src="h&#116;tps://example.org/pixel">' }), null);
});

test("figura recusa atributos que podem carregar recursos externos", () => {
  assert.equal(limparFigura('<svg><image href="h&#116;tps://example.org/pixel" /></svg>'), null);
});

test("HTML responsivo sem rede continua disponível", () => {
  assert.ok(limparPlayground({ title: "Frações", html: '<!doctype html><html><head><meta name="viewport" content="width=device-width"></head><body><input type="range"><script>document.querySelector("input").oninput = () => {};</script></body></html>' }));
});
