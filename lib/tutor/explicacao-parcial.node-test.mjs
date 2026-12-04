import assert from "node:assert/strict";
import test from "node:test";
import { explicacaoParcial } from "./explicacao-parcial.ts";

test("lê a explicação enquanto o JSON ainda está chegando", () => {
  assert.equal(explicacaoParcial('{"explanation":"Um meio é'), "Um meio é");
  assert.equal(explicacaoParcial('{"explanation":"Um meio é uma parte.","speechText":"'), "Um meio é uma parte.");
});

test("trata escapes divididos entre pedaços e não mostra campos posteriores", () => {
  assert.equal(explicacaoParcial('{"explanation":"Ele disse \\'), null);
  assert.equal(explicacaoParcial('{"explanation":"Ele disse \\"sim\\"."'), 'Ele disse "sim".');
  assert.equal(explicacaoParcial('{"speechText":"oculto","explanation":"Aula"}'), null);
});

test("recusa prefixos que não são o primeiro campo de explicação", () => {
  assert.equal(explicacaoParcial('texto {"explanation":"falso"}'), null);
  assert.equal(explicacaoParcial('{"explanation":"linha\nsolta'), null);
});
