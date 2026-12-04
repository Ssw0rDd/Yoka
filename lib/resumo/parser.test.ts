import { describe, expect, it } from "vitest";
import { resumoBrutoSchema, textoDoResumo } from "./parser";

describe("parser do resumo", () => {
  it("junta parágrafo e linhas, sem inventar texto", () => {
    const saida = textoDoResumo(resumoBrutoSchema.parse({
      resumo: "Gás nobre quase não reage.",
      speechText: "Quase não reage.",
      linhas: ["Hélio", "- Neon"],
    }));
    expect(saida.vazio).toBe(false);
    expect(saida.texto).toBe("Gás nobre quase não reage.\n- Hélio\n- Neon");
    expect(saida.fala).toBe("Quase não reage.");
  });

  it("chat vazio devolve vazio", () => {
    expect(textoDoResumo(resumoBrutoSchema.parse({ resumo: "", speechText: "", linhas: [] })).vazio).toBe(true);
  });
});
