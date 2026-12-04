import { describe, expect, it } from "vitest";
import { detalheDeUso, lerDetalheDeUso, registroDe } from "./log";
import { painelDeModelos, usoPorNivel } from "./uso-modelos";

const uso = (funcao: string, modelo: string, ms: number, ok: boolean, nivel: string | null) =>
  registroDe("modelo", detalheDeUso({ funcao, modelo, ms, ok, nivel }), Date.parse("2026-12-04T12:00:00Z"), "ana");

describe("registro de uso de modelo", () => {
  it("formato exato funcao|modelo|ms|ok/falha|nivel, e lê de volta", () => {
    const detalhe = detalheDeUso({ funcao: "escrita", modelo: "openai/gpt-oss-120b (free)", ms: 1234.4, ok: true, nivel: "yoka-agil" });
    expect(detalhe).toBe("escrita|openai/gpt-oss-120b (free)|1234|ok|yoka-agil");
    expect(detalheDeUso({ funcao: "triagem", modelo: "kafox-free", ms: 90, ok: false, nivel: null })).toBe("triagem|kafox-free|90|falha|-");
    // O filtro de segredo do log não estraga a linha.
    expect(registroDe("modelo", detalhe).detalhe).toBe(detalhe);
    expect(lerDetalheDeUso(detalhe)).toEqual({ funcao: "escrita", modelo: "openai/gpt-oss-120b (free)", ms: 1234, ok: true, nivel: "yoka-agil" });
    expect(lerDetalheDeUso("triagem|kafox-free|90|falha|-")).toMatchObject({ ok: false, nivel: null });
    expect(lerDetalheDeUso("lixo")).toBeNull();
    expect(lerDetalheDeUso("a|b|x|ok|-")).toBeNull();
    expect(lerDetalheDeUso("a|b|1|talvez|-")).toBeNull();
  });

  it("soma por nível e por modelo, sem contar o bastidor", () => {
    const porNivel = usoPorNivel([
      uso("escrita", "openai/gpt-oss-120b (free)", 1_000, false, "yoka-agil"),
      uso("escrita", "minimax-m3.1-flash:free", 3_000, true, "yoka-agil"),
      uso("prova", "minimax-m3.1-flash:free", 5_000, true, "yoka-agil"),
      uso("triagem", "openai/gpt-oss-20b (free)", 500, true, null),
      registroDe("turno", "pergunta 1 de 3"),
    ]);
    expect(porNivel["yoka-agil"]).toEqual({
      chamadas: 3,
      falhas: 1,
      msMedio: 3_000,
      porModelo: [
        { modelo: "minimax-m3.1-flash:free", chamadas: 2, falhas: 0, msMedio: 4_000 },
        { modelo: "openai/gpt-oss-120b (free)", chamadas: 1, falhas: 1, msMedio: 1_000 },
      ],
    });
    expect(porNivel["yoka-leve"]).toEqual({ chamadas: 0, falhas: 0, msMedio: 0, porModelo: [] });
  });

  it("painel traz os quatro níveis com cadeia, ligado e uso", () => {
    const painel = painelDeModelos(["yoka-max"], [uso("escrita", "deepseek-freemium (free)", 2_000, true, "yoka-max")]);
    expect(painel.map((nivel) => [nivel.id, nivel.ligado])).toEqual([
      ["yoka-leve", true], ["yoka-agil", true], ["yoka-pro", true], ["yoka-max", false],
    ]);
    expect(painel[3]!.cadeia[0]).toBe("deepseek-freemium (free)");
    expect(painel[3]!.uso.chamadas).toBe(1);
    expect(painel[3]).toMatchObject({ nome: "Yoka Max", planoMinimo: "tutor" });
  });
});
