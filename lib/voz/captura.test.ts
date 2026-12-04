import { describe, expect, it } from "vitest";
import { CapturaContinua } from "./captura";

describe("captura contínua", () => {
  it("fechar duas vezes solta uma vez e ignora áudio novo", async () => {
    const captura = new CapturaContinua(16_000);
    let desligou = 0;
    captura.conectar(() => {
      desligou += 1;
    });
    captura.escutar();
    captura.receber(new Float32Array(16_000).fill(0.2));
    captura.fechar();
    captura.fechar();
    captura.receber(new Float32Array(16_000).fill(0.8));
    expect(desligou).toBe(1);
    const audio = await captura.terminar();
    expect(audio.size).toBe(44);
  });
});
