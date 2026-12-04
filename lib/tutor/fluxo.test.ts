import { describe, expect, it } from "vitest";
import { transmitirTurno } from "./fluxo";

async function eventos(resposta: Response) {
  return (await resposta.text()).trim().split("\n").map((linha) => JSON.parse(linha));
}

describe("fluxo do turno com etapas", () => {
  it("manda cada etapa como linha própria e corta a repetição seguida", async () => {
    const resposta = transmitirTurno(async (_signal, publicar, anunciar) => {
      anunciar({ id: "entender" });
      anunciar({ id: "entender" });
      anunciar({ id: "buscar", detalhe: "gás nobre" });
      publicar("Gás nobre é estável.");
      anunciar({ id: "revisar" });
      return Response.json({ chat: { id: "c1" } });
    }, new AbortController().signal);
    expect(await eventos(resposta)).toEqual([
      { type: "start" },
      { type: "etapa", etapa: { id: "entender" } },
      { type: "etapa", etapa: { id: "buscar", detalhe: "gás nobre" } },
      { type: "preview", text: "Gás nobre é estável." },
      { type: "etapa", etapa: { id: "revisar" } },
      { type: "final", chat: { id: "c1" } },
    ]);
  });

  it("depois do cancelamento não sai etapa nenhuma", async () => {
    const controle = new AbortController();
    const resposta = transmitirTurno(async (_signal, _publicar, anunciar) => {
      controle.abort();
      anunciar({ id: "escrever" });
      return new Response(null, { status: 499 });
    }, controle.signal);
    const linhas = await eventos(resposta);
    expect(linhas.some((linha) => linha.type === "etapa")).toBe(false);
  });
});
