import { describe, expect, it } from "vitest";
import { detalheDoLog } from "./log";
import { avisoDaManutencao, limparManutencao, manutencaoAtiva } from "./manutencao";
import { precisaEntender, rotuloDispensa, rotuloDoNivel, textoDoAnuncio } from "./nivel";

describe("admin: anúncio, log e manutenção", () => {
  it("corta HTML e exige 4 a 140 caracteres", () => {
    expect(textoDoAnuncio("<b>oi</b>")).toBe("");
    expect(textoDoAnuncio("Sala fechada hoje")).toBe("Sala fechada hoje");
    expect(textoDoAnuncio(`<script>x</script>${"a".repeat(200)}`).length).toBe(140);
  });

  it("urgente pede entendi", () => {
    expect(precisaEntender("urgente")).toBe(true);
    expect(precisaEntender("info")).toBe(false);
    expect(rotuloDispensa("urgente")).toBe("Entendi");
    expect(rotuloDispensa("info")).toBe("Dispensar");
    expect(rotuloDoNivel("urgente")).toBe("Urgente");
    expect(rotuloDoNivel("aviso")).toBe("Aviso");
    expect(rotuloDoNivel("info")).toBe("Info");
  });

  it("log omite senha e chave", () => {
    expect(detalheDoLog("Bearer tokensecreto")).not.toContain("tokensecreto");
    expect(detalheDoLog("password=abc")).not.toMatch(/password/i);
  });

  it("manutenção sem prazo só o admin solta", () => {
    expect(manutencaoAtiva(limparManutencao({ ligada: true, texto: "pausa", ate: null }))).toBe(true);
    expect(manutencaoAtiva(limparManutencao({ ligada: true, texto: "pausa", ate: "2000-01-01T00:00:00.000Z" }))).toBe(false);
    expect(manutencaoAtiva(limparManutencao({ ligada: false }))).toBe(false);
    expect(avisoDaManutencao(limparManutencao({ ligada: true, texto: "<b></b>" }))).toBe(
      "O Yoka está em manutenção. Tente de novo em instantes.",
    );
    expect(avisoDaManutencao(limparManutencao({ ligada: true, texto: "Sala em pausa agora" }))).toBe("Sala em pausa agora");
  });
});
