import { describe, expect, it } from "vitest";
import { criarDetectorFala } from "./detector";

describe("fim da fala da pessoa", () => {
  it("espera uma fala contínua e um silêncio antes de encerrar", () => {
    const detector = criarDetectorFala(0);
    expect(detector.observar(0.2, 100)).toBe(false);
    expect(detector.houveFala()).toBe(false);
    expect(detector.observar(0.2, 350)).toBe(false);
    expect(detector.houveFala()).toBe(true);
    expect(detector.observar(0.01, 400)).toBe(false);
    expect(detector.observar(0.01, 2000)).toBe(true);
  });

  it("um ruído curto não conta como fala, e 60 segundos encerram mesmo assim", () => {
    const curto = criarDetectorFala(0);
    expect(curto.observar(0.2, 50)).toBe(false);
    expect(curto.observar(0.01, 80)).toBe(false);
    expect(curto.houveFala()).toBe(false);

    const longo = criarDetectorFala(0);
    expect(longo.observar(0.01, 60_000)).toBe(true);
  });
});

describe("tempo real", () => {
  it("uma pausa curta encerra a vez quando o silêncio pedido é curto", () => {
    const detector = criarDetectorFala(0, false, 900);
    detector.observar(0.2, 0);
    detector.observar(0.2, 300);
    expect(detector.falandoAgora()).toBe(true);
    expect(detector.observar(0.01, 400)).toBe(false);
    expect(detector.falandoAgora()).toBe(false);
    expect(detector.observar(0.01, 1200)).toBe(false);
    expect(detector.observar(0.01, 1310)).toBe(true);
  });
});
