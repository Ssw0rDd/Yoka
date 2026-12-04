import assert from "node:assert/strict";
import test from "node:test";
import { atalhoDesfazerDesenho } from "./atalhos.ts";

test("Ctrl ou Command mais Z desfaz desenho fora de campos de texto", () => {
  const fora = { closest: () => null };
  assert.equal(atalhoDesfazerDesenho({ key: "z", ctrlKey: true, metaKey: false, shiftKey: false, altKey: false, target: fora }), true);
  assert.equal(atalhoDesfazerDesenho({ key: "Z", ctrlKey: false, metaKey: true, shiftKey: false, altKey: false, target: fora }), true);
});

test("digitar e atalhos de refazer conservam o comportamento do navegador", () => {
  const campo = { closest: () => ({ tagName: "TEXTAREA" }) };
  assert.equal(atalhoDesfazerDesenho({ key: "z", ctrlKey: true, metaKey: false, shiftKey: false, altKey: false, target: campo }), false);
  assert.equal(atalhoDesfazerDesenho({ key: "z", ctrlKey: true, metaKey: false, shiftKey: true, altKey: false, target: { closest: () => null } }), false);
  assert.equal(atalhoDesfazerDesenho({ key: "z", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, target: { closest: () => null } }), false);
});
