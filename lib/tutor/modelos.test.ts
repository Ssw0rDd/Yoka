import { describe, expect, it } from "vitest";
import { CATALOGO } from "./gateway";
import { FUNCOES_DO_NIVEL, limparDesligados, MODELOS, modeloEfetivo, modelosPublicos, recusaDoModelo } from "./modelos";

describe("níveis de modelo", () => {
  it("quatro níveis em ordem de plano, com as cadeias combinadas", () => {
    expect(MODELOS.map((modelo) => [modelo.id, modelo.nome, modelo.planoMinimo])).toEqual([
      ["yoka-leve", "Yoka Leve", "livre"],
      ["yoka-agil", "Yoka Ágil", "estudo"],
      ["yoka-pro", "Yoka Pro", "foco"],
      ["yoka-max", "Yoka Max", "tutor"],
    ]);
    expect(MODELOS[0]!.cadeia).toEqual(["openai/gpt-oss-20b (free)", "nvidia/nemotron-3.5-lightning-30b-a3b (free)", "kafox-free"]);
    expect(MODELOS[1]!.cadeia).toEqual(["openai/gpt-oss-120b (free)", "minimax-m3.1-flash:free", "openai/gpt-oss-20b (free)", "kafox-free"]);
    expect(MODELOS[2]!.cadeia).toEqual([
      "qwen/qwen3.8-27b (free)", "nvidia/nemotron-3.5-super-vl-120b-a12b (free)", "openai/gpt-oss-120b (free)", "kafox-free",
    ]);
    expect(MODELOS[3]!.cadeia).toEqual([
      "deepseek-freemium (free)", "qwen/qwen3.8-27b (free)", "nvidia/nemotron-3.5-super-vl-120b-a12b (free)", "openai/gpt-oss-120b (free)", "kafox-free",
    ]);
    for (const modelo of MODELOS) {
      for (const id of modelo.cadeia) expect(CATALOGO).toContain(id);
      expect(modelo.descricao.length).toBeGreaterThan(5);
      expect(modelo.descricao.length).toBeLessThanOrEqual(60);
    }
  });

  it("o nível vale para o que a pessoa lê, inclusive a voz (escrita), e não para o bastidor", () => {
    expect([...FUNCOES_DO_NIVEL].sort()).toEqual(["cartoes", "correcao", "desafio", "escrita", "explicar_de_volta", "prova", "resumo"]);
  });

  it("modelosPublicos marca o que o plano libera e o que está ligado", () => {
    expect(modelosPublicos("livre").map((modelo) => modelo.liberado)).toEqual([true, false, false, false]);
    expect(modelosPublicos("estudo").map((modelo) => modelo.liberado)).toEqual([true, true, false, false]);
    expect(modelosPublicos("foco").map((modelo) => modelo.liberado)).toEqual([true, true, true, false]);
    expect(modelosPublicos("tutor").map((modelo) => modelo.liberado)).toEqual([true, true, true, true]);
    expect(modelosPublicos("tutor", ["yoka-max"]).map((modelo) => modelo.ligado)).toEqual([true, true, true, false]);
    // O nível base nunca aparece desligado.
    expect(modelosPublicos("livre", ["yoka-leve"])[0]!.ligado).toBe(true);
    expect(Object.keys(modelosPublicos("livre")[0]!).sort()).toEqual(["descricao", "id", "liberado", "ligado", "nome", "planoMinimo"]);
  });

  it("modeloEfetivo: sem escolha, o melhor que o plano libera", () => {
    expect(modeloEfetivo(undefined, "livre")).toBe("yoka-leve");
    expect(modeloEfetivo(undefined, "estudo")).toBe("yoka-agil");
    expect(modeloEfetivo(undefined, "foco")).toBe("yoka-pro");
    expect(modeloEfetivo(undefined, "tutor")).toBe("yoka-max");
  });

  it("modeloEfetivo respeita a escolha permitida e cai sozinho quando o plano baixa ou o nível desliga", () => {
    expect(modeloEfetivo("yoka-leve", "tutor")).toBe("yoka-leve");
    expect(modeloEfetivo("yoka-max", "estudo")).toBe("yoka-agil");
    expect(modeloEfetivo("yoka-pro", "livre")).toBe("yoka-leve");
    expect(modeloEfetivo("yoka-max", "tutor", ["yoka-max"])).toBe("yoka-pro");
    expect(modeloEfetivo(undefined, "tutor", ["yoka-max", "yoka-pro", "yoka-agil"])).toBe("yoka-leve");
    expect(modeloEfetivo("modelo-inventado", "foco")).toBe("yoka-pro");
  });

  it("recusaDoModelo: 400 para desconhecido, 403 acima do plano ou desligado", () => {
    expect(recusaDoModelo("yoka-ultra", "tutor")).toMatchObject({ status: 400 });
    expect(recusaDoModelo(42, "tutor")).toMatchObject({ status: 400 });
    const acima = recusaDoModelo("yoka-max", "foco");
    expect(acima).toMatchObject({ status: 403 });
    expect(acima!.mensagem).toContain("Tutor");
    expect(recusaDoModelo("yoka-pro", "foco", ["yoka-pro"])).toMatchObject({ status: 403 });
    expect(recusaDoModelo("yoka-pro", "foco")).toBeNull();
    expect(recusaDoModelo("yoka-leve", "livre", ["yoka-leve"])).toBeNull();
  });

  it("limparDesligados guarda só IDs conhecidos, sem repetir e sem o nível base", () => {
    expect(limparDesligados(["yoka-max", "yoka-max", "nada", "yoka-leve", 3])).toEqual(["yoka-max"]);
    expect(limparDesligados("yoka-max")).toEqual([]);
  });
});
