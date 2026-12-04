import { describe, expect, it } from "vitest";
import { Cancelado } from "@/lib/tutor/cancelamento";
import { comReserva } from "./reserva";
import { transcreverAudio, falarTexto } from "./remoto";

describe("voz", () => {
  it("usa o segundo vendedor quando o primeiro falha", async () => {
    const texto = await comReserva([
      async () => {
        throw new Error("Fish 503");
      },
      async () => "revolução francesa",
    ]);
    expect(texto).toBe("revolução francesa");
  });

  it("um corte não chama o vendedor seguinte", async () => {
    let segundo = false;
    await expect(
      comReserva([
        async () => {
          throw new Cancelado();
        },
        async () => {
          segundo = true;
          return "não devia";
        },
      ]),
    ).rejects.toBeInstanceOf(Cancelado);
    expect(segundo).toBe(false);
  });

  it("uma transcrição já cortada não chama a rede", async () => {
    const controle = new AbortController();
    controle.abort();
    await expect(transcreverAudio(new Uint8Array([1, 2, 3]), "audio/webm", controle.signal)).rejects.toBeInstanceOf(
      Cancelado,
    );
  });

  it("uma leitura já cortada não chama a rede", async () => {
    const controle = new AbortController();
    controle.abort();
    await expect(falarTexto("olá", controle.signal)).rejects.toBeInstanceOf(Cancelado);
  });
});
