import { describe, expect, it } from "vitest";
import { corteManual, corteSobrevive, criarDetectorCorte, observarCorte } from "./corte";

describe("corte da fala da IA", () => {
  it("não corta no começo da resposta, mesmo com voz alta", () => {
    expect(observarCorte({ inicio: 0, agora: 1000, nivel: 0.9, altoDesde: 0, sensivel: true })).toEqual({
      cortar: false,
      altoDesde: 0,
    });
  });

  it("uma fala contínua corta, e o silêncio zera a contagem", () => {
    const comeco = observarCorte({ inicio: 0, agora: 2000, nivel: 0.5, altoDesde: 0, sensivel: false });
    expect(comeco).toEqual({ cortar: false, altoDesde: 2000 });
    expect(observarCorte({ inicio: 0, agora: 3100, nivel: 0.5, altoDesde: 2000, sensivel: false }).cortar).toBe(true);
    expect(observarCorte({ inicio: 0, agora: 2700, nivel: 0.5, altoDesde: 2000, sensivel: false }).cortar).toBe(true);
    expect(observarCorte({ inicio: 0, agora: 2500, nivel: 0.5, altoDesde: 2000, sensivel: true }).cortar).toBe(true);
    expect(observarCorte({ inicio: 0, agora: 2600, nivel: 0.05, altoDesde: 2000, sensivel: false })).toEqual({
      cortar: false,
      altoDesde: 0,
    });
  });

  it("o toque guarda o áudio recente e ainda exige uma fala de verdade", () => {
    expect(corteManual(5_000)).toEqual({ desde: 3_800, preparada: true, falaConfirmada: false });
  });

  it("não interrompe a IA quando o microfone capta apenas o som que ela reproduz", () => {
    let altoDesde = 0;
    let cortou = false;
    for (let agora = 2_000; agora <= 2_800; agora += 80) {
      const amostra = { inicio: 0, agora, nivel: 0.34, nivelDaIa: 0.48, altoDesde, sensivel: false };
      const resultado = observarCorte(amostra);
      altoDesde = resultado.altoDesde;
      cortou ||= resultado.cortar;
    }
    expect(cortou).toBe(false);
  });

  it("não corta a fala por eco forte do próprio alto-falante", () => {
    const detector = criarDetectorCorte(0);
    let cortou = false;
    for (let agora = 0; agora <= 3_000; agora += 80) {
      const resultado = detector.observar({
        agora,
        nivel: 0.62,
        nivelDaIa: 0.48,
        sensivel: false,
      });
      cortou ||= resultado.cortar;
    }
    expect(cortou).toBe(false);
  });

  it("não corta pelo eco quando o áudio da IA começa depois de um silêncio", () => {
    const detector = criarDetectorCorte(0);
    let cortou = false;
    for (let agora = 0; agora <= 3_500; agora += 80) {
      const tocando = agora >= 2_000;
      const resultado = detector.observar({
        agora,
        nivel: tocando ? 0.62 : 0.02,
        nivelDaIa: tocando ? 0.48 : 0,
        sensivel: false,
      });
      cortou ||= resultado.cortar;
    }
    expect(cortou).toBe(false);
  });

  it("ignora um pico isolado antes de calibrar o eco do alto-falante", () => {
    const detector = criarDetectorCorte(0);
    let cortou = false;
    for (let agora = 0; agora <= 3_500; agora += 80) {
      const tocando = agora === 160 || agora >= 2_000;
      const resultado = detector.observar({
        agora,
        nivel: tocando ? 0.62 : 0.02,
        nivelDaIa: tocando ? 0.48 : 0,
        sensivel: false,
      });
      cortou ||= resultado.cortar;
    }
    expect(cortou).toBe(false);
  });

  it("a fala da pessoa ainda interrompe depois de um início silencioso", () => {
    const detector = criarDetectorCorte(0);
    let cortou = false;
    for (let agora = 0; agora <= 5_000; agora += 80) {
      const tocando = agora >= 2_000;
      const resultado = detector.observar({
        agora,
        nivel: agora >= 4_000 ? 0.85 : tocando ? 0.62 : 0.02,
        nivelDaIa: tocando ? 0.48 : 0,
        sensivel: false,
      });
      cortou ||= resultado.cortar;
    }
    expect(cortou).toBe(true);
  });

  it("a voz da pessoa ainda corta depois da calibração do eco", () => {
    const detector = criarDetectorCorte(0);
    let cortou = false;
    for (let agora = 0; agora <= 3_000; agora += 80) {
      const resultado = detector.observar({
        agora,
        nivel: agora < 2_000 ? 0.62 : 0.82,
        nivelDaIa: 0.48,
        sensivel: false,
      });
      cortou ||= resultado.cortar;
    }
    expect(cortou).toBe(true);
  });

  it("a voz do usuário ainda interrompe a IA durante a reprodução", () => {
    let altoDesde = 0;
    let cortou = false;
    for (let agora = 2_000; agora <= 2_800; agora += 80) {
      const resultado = observarCorte({
        inicio: 0,
        agora,
        nivel: 0.74,
        nivelDaIa: 0.48,
        altoDesde,
        sensivel: false,
      });
      altoDesde = resultado.altoDesde;
      cortou ||= resultado.cortar;
    }
    expect(cortou).toBe(true);
  });

  it("parar abandona o corte para a próxima fala não herdar a correção", () => {
    expect(corteSobrevive(true, true)).toBe(false);
    expect(corteSobrevive(true, false)).toBe(true);
    expect(corteSobrevive(false, false)).toBe(false);
  });
});
