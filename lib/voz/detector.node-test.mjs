import assert from "node:assert/strict";
import test from "node:test";
import { criarDetectorFala } from "./detector.ts";

test("pausa de um segundo no meio da frase não encerra a gravação", () => {
  const detector = criarDetectorFala(1000);
  detector.observar(0.13, 1100);
  detector.observar(0.13, 1400);
  assert.equal(detector.observar(0.01, 1500), false);
  assert.equal(detector.observar(0.01, 2500), false);
  assert.equal(detector.observar(0.01, 3200), true);
});

test("ruído curto não inicia uma fala", () => {
  const detector = criarDetectorFala(1000);
  detector.observar(0.12, 1100);
  detector.observar(0.01, 1200);
  assert.equal(detector.houveFala(), false);
});

test("fala já confirmada na interrupção pode terminar depois do silêncio", () => {
  const detector = criarDetectorFala(1000, true);
  assert.equal(detector.houveFala(), true);
  assert.equal(detector.observar(0.01, 1100), false);
  assert.equal(detector.observar(0.01, 2800), true);
});
