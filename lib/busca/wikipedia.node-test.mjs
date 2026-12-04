import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, contexto, proximo) {
    if (specifier.startsWith("@/")) return proximo(new URL(`${specifier.slice(2)}.ts`, new URL("../../", import.meta.url)).href, contexto);
    if (specifier.startsWith("./") && !specifier.endsWith(".ts")) return proximo(new URL(`${specifier}.ts`, contexto.parentURL).href, contexto);
    return proximo(specifier, contexto);
  },
});

const { pesquisarWikipedia } = await import("./wikipedia.ts");

test("cancelar turno interrompe a busca externa em andamento", async () => {
  const controle = new AbortController();
  let sinal;
  const buscar = async (_url, init) => {
    sinal = init.signal;
    return new Promise((_resolver, rejeitar) => {
      init.signal.addEventListener("abort", () => rejeitar(new DOMException("Cancelado", "AbortError")), { once: true });
    });
  };
  const busca = pesquisarWikipedia("frações", buscar, controle.signal);
  controle.abort();
  assert.equal(sinal.aborted, true);
  await assert.rejects(busca, { name: "AbortError" });
});
