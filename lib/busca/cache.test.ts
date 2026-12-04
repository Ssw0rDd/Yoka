import { describe, expect, it } from "vitest";
import { CacheComPrazo } from "./cache";

describe("cache da busca", () => {
  it("devolve o valor dentro do prazo e esquece depois", () => {
    let relogio = 0;
    const cache = new CacheComPrazo<string>(1_000, 10, () => relogio);
    cache.gravar("gás nobre", "resultado");
    relogio = 999;
    expect(cache.ler("gás nobre")).toBe("resultado");
    relogio = 1_000;
    expect(cache.ler("gás nobre")).toBeUndefined();
  });

  it("passando do máximo, a consulta mais antiga sai primeiro", () => {
    const cache = new CacheComPrazo<number>(60_000, 2, () => 0);
    cache.gravar("a", 1);
    cache.gravar("b", 2);
    cache.gravar("c", 3);
    expect(cache.ler("a")).toBeUndefined();
    expect(cache.ler("b")).toBe(2);
    expect(cache.ler("c")).toBe(3);
  });
});
