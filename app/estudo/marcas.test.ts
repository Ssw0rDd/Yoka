// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { gravarMarcas, intervaloDoTexto, lerMarcas, normalizarTrecho } from "./marcas";

describe("marcas do texto", () => {
  beforeEach(() => window.localStorage.clear());

  it("acha trecho que atravessa negrito e quebra de linha", () => {
    const raiz = document.createElement("div");
    raiz.append("O ", Object.assign(document.createElement("strong"), { textContent: "delta" }), " decide\n   quantas raízes há.");
    const intervalo = intervaloDoTexto(raiz, "delta decide quantas");
    expect(intervalo?.toString().replace(/\s+/g, " ")).toBe("delta decide quantas");
    expect(intervaloDoTexto(raiz, "não existe")).toBeNull();
  });

  it("guarda por chat e ignora lixo", () => {
    gravarMarcas("c1", [{ mensagemId: "m1", texto: "delta" }]);
    expect(lerMarcas("c1")).toEqual([{ mensagemId: "m1", texto: "delta" }]);
    expect(lerMarcas("c2")).toEqual([]);
    window.localStorage.setItem("yoka-marcas:c3", "{quebrado");
    expect(lerMarcas("c3")).toEqual([]);
    window.localStorage.setItem("yoka-marcas:c4", JSON.stringify([{ mensagemId: 1 }, { mensagemId: "m", texto: "ok" }]));
    expect(lerMarcas("c4")).toEqual([{ mensagemId: "m", texto: "ok" }]);
  });

  it("normaliza espaços", () => {
    expect(normalizarTrecho("  a \n b  ")).toBe("a b");
  });
});
