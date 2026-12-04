import { beforeEach, describe, expect, it, vi } from "vitest";

const freioBloqueio = vi.hoisted(() => vi.fn(async () => null as Response | null));
const falarTexto = vi.hoisted(() => vi.fn(async () => new Uint8Array([1, 2, 3])));
const transcreverAudio = vi.hoisted(() => vi.fn(async () => "era a Bastilha"));
const freioManutencao = vi.hoisted(() => vi.fn(async (): Promise<Response | null> => null));

vi.mock("@/lib/identidade/sessao", () => ({ usuarioId: async () => "ana" }));
vi.mock("@/lib/api/bloqueio", () => ({ freioBloqueio }));
vi.mock("@/lib/api/manutencao", () => ({ freioManutencao }));
vi.mock("@/lib/limite", () => ({ permitir: () => true }));
vi.mock("@/lib/diario/arquivo", () => ({
  diarioAtual: async () => ({ planoDe: () => ({ voz: true }) }),
}));
vi.mock("@/lib/voz/remoto", () => ({ falarTexto, transcreverAudio }));

import { POST as falar } from "./falar/route";
import { POST as transcrever } from "./transcrever/route";

function pausa() {
  return Response.json(
    { error: { code: "BLOQUEIO", message: "A equipe bloqueou sua conta.", motivo: "Fora do combinado", ate: null } },
    { status: 403 },
  );
}

describe("voz durante a pausa", () => {
  beforeEach(() => {
    freioBloqueio.mockReset();
    freioBloqueio.mockResolvedValue(null);
    falarTexto.mockClear();
    transcreverAudio.mockClear();
    freioManutencao.mockReset().mockResolvedValue(null);
  });

  it("não entrega a leitura se a pausa chega depois do áudio", async () => {
    freioBloqueio.mockResolvedValueOnce(null).mockResolvedValueOnce(pausa());
    const resposta = await falar(new Request("http://localhost/api/voz/falar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ texto: "A Bastilha caiu." }),
    }));
    expect(falarTexto).toHaveBeenCalledOnce();
    expect(resposta.status).toBe(403);
    expect(await resposta.json()).toMatchObject({
      error: { code: "BLOQUEIO", motivo: "Fora do combinado", ate: null },
    });
  });

  it("não entrega a transcrição se a pausa chega depois do texto", async () => {
    freioBloqueio.mockResolvedValueOnce(null).mockResolvedValueOnce(pausa());
    const corpo = new FormData();
    corpo.set("audio", new File([new Uint8Array([1, 2, 3, 4])], "fala.webm", { type: "audio/webm" }));
    const resposta = await transcrever(new Request("http://localhost/api/voz/transcrever", { method: "POST", body: corpo }));
    expect(transcreverAudio).toHaveBeenCalledOnce();
    expect(resposta.status).toBe(403);
    expect(await resposta.json()).toMatchObject({ error: { code: "BLOQUEIO", motivo: "Fora do combinado" } });
  });

  it("não envia áudio remoto quando há manutenção", async () => {
    freioManutencao.mockResolvedValue(Response.json({ error: { code: "MANUTENCAO", message: "Em manutenção." } }, { status: 503 }));
    const corpo = new FormData();
    corpo.set("audio", new File([new Uint8Array([1, 2, 3, 4])], "fala.webm", { type: "audio/webm" }));
    const leitura = await falar(new Request("http://localhost/api/voz/falar", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ texto: "A Bastilha caiu." }),
    }));
    const transcricao = await transcrever(new Request("http://localhost/api/voz/transcrever", { method: "POST", body: corpo }));
    expect(leitura.status).toBe(503);
    expect(transcricao.status).toBe(503);
    expect(falarTexto).not.toHaveBeenCalled();
    expect(transcreverAudio).not.toHaveBeenCalled();
  });

  it("não entrega áudio nem transcrição quando a manutenção começa durante a chamada remota", async () => {
    let ativa = false;
    freioManutencao.mockImplementation(async () => ativa
      ? Response.json({ error: { code: "MANUTENCAO", message: "Em manutenção." } }, { status: 503 })
      : null);
    falarTexto.mockImplementationOnce(async () => { ativa = true; return new Uint8Array([1, 2, 3]); });
    const leitura = await falar(new Request("http://localhost/api/voz/falar", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ texto: "A Bastilha caiu." }),
    }));
    expect(leitura.status).toBe(503);

    ativa = false;
    transcreverAudio.mockImplementationOnce(async () => { ativa = true; return "era a Bastilha"; });
    const corpo = new FormData();
    corpo.set("audio", new File([new Uint8Array([1, 2, 3, 4])], "fala.webm", { type: "audio/webm" }));
    const transcricao = await transcrever(new Request("http://localhost/api/voz/transcrever", { method: "POST", body: corpo }));
    expect(transcricao.status).toBe(503);
  });
});
