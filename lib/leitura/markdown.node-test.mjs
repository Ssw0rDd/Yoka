import assert from "node:assert/strict";
import test from "node:test";
import { lerInline } from "./markdown.ts";

test("prova mostra x/y e 1/2 como frações sem alterar palavras", () => {
  assert.deepEqual(lerInline("Calcule x/y e 1/2, mas preserve e/ou."), [
    { tipo: "texto", texto: "Calcule " },
    { tipo: "fracao", num: "x", den: "y" },
    { tipo: "texto", texto: " e " },
    { tipo: "fracao", num: "1", den: "2" },
    { tipo: "texto", texto: ", mas preserve e/ou." },
  ]);
});

test("prova e cartões mostram expoentes sem alterar texto comum", () => {
  assert.deepEqual(lerInline("Resolva x^2 + (a+b)^(n+1) e 10^-3; use e/ou."), [
    { tipo: "texto", texto: "Resolva " },
    { tipo: "potencia", base: "x", expoente: "2" },
    { tipo: "texto", texto: " + " },
    { tipo: "potencia", base: "(a+b)", expoente: "n+1" },
    { tipo: "texto", texto: " e " },
    { tipo: "potencia", base: "10", expoente: "-3" },
    { tipo: "texto", texto: "; use e/ou." },
  ]);
});

test("símbolos matemáticos também funcionam na prova", () => {
  assert.deepEqual(lerInline("π/2 e x^{n+1}"), [
    { tipo: "fracao", num: "π", den: "2" },
    { tipo: "texto", texto: " e " },
    { tipo: "potencia", base: "x", expoente: "n+1" },
  ]);
});

test("potências também aparecem dentro de frações curtas", () => {
  assert.deepEqual(lerInline("Compare x^2/y e a^3/b^2."), [
    { tipo: "texto", texto: "Compare " },
    { tipo: "fracao", num: "x^2", den: "y" },
    { tipo: "texto", texto: " e " },
    { tipo: "fracao", num: "a^3", den: "b^2" },
    { tipo: "texto", texto: "." },
  ]);
});
