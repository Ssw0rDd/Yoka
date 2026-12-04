import { describe, expect, it } from "vitest";
import { ALFABETO_SALA, codigoLimpo, gabaritoDaSala, hashDoCodigo, novoCodigoSala } from "./sala";
import type { Chat } from "@/lib/diario/diario";

describe("código da sala do desafio", () => {
  it("é curto, sem 0 O 1 I, e o hash não guarda o código em claro", () => {
    const permitido = new Set([...ALFABETO_SALA]);
    const codigo = novoCodigoSala();
    expect(codigo).toHaveLength(6);
    expect([...codigo].every((letra) => permitido.has(letra))).toBe(true);
    expect(codigo).not.toMatch(/[01IO]/);
    expect(ALFABETO_SALA).not.toMatch(/[01IO]/);
    expect(hashDoCodigo(codigo)).not.toBe(codigo);
    expect(hashDoCodigo(codigo)).toBe(hashDoCodigo(codigo));
  });

  it("recusa código sujo", () => {
    expect(codigoLimpo("ab-cd!")).toBeNull();
    expect(codigoLimpo("abc")).toBeNull();
    expect(codigoLimpo("kahoot")).toBeNull();
    expect(codigoLimpo("cdefgh")).toBe("CDEFGH");
  });

  it("depois do placar ainda usa o gabarito guardado no chat", () => {
    const items = [{ id: "q1", kind: "multipla" as const, stem: "x", choices: [], answer: "A", why: "porque" }];
    const chat = {
      desafio: { provaId: "d1", items },
      desafioSalas: [],
    } as Pick<Chat, "desafio" | "desafioSalas">;
    expect(gabaritoDaSala(chat as Chat, "d1")).toEqual(items);
  });
});
