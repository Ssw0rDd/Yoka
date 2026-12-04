import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./api";
import type { Etapa } from "@/lib/tutor/types";

function fluxo(linhas: string[]): Response {
  const codificar = new TextEncoder();
  return new Response(new ReadableStream({
    start(controle) {
      for (const linha of linhas) controle.enqueue(codificar.encode(linha));
      controle.close();
    },
  }), { headers: { "Content-Type": "application/x-ndjson" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("api.turno com etapas", () => {
  it("chama onEtapa a cada etapa válida e ignora o que não reconhece", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => fluxo([
      '{"type":"start"}\n{"type":"etapa","etapa":{"id":"entender"}}\n',
      '{"type":"etapa","etapa":{"id":"buscar","detalhe":"frações"}}\n{"type":"preview","text":"Um meio"}\n',
      '{"type":"etapa","etapa":{"id":"apagar_conta"}}\n',
      '{"type":"etapa","etapa":{"id":"escrever","detalhe":42}}\n',
      '{"type":"etapa","etapa":"revisar"}\n{"type":"etapa"}\n{"type":"novidade","x":1}\n',
      '{"type":"etapa","etapa":{"id":"buscar","detalhe":"veja https://mal.example/x"}}\n',
      '{"type":"etapa","etapa":{"id":"escrever","detalhe":"<b>com 2 fontes</b>"}}\n',
      '{"type":"etapa","etapa":{"id":"revisar","detalhe":"com 2 fontes","extra":"ignorar"}}\n',
      '{"type":"final","chat":{"id":"c1"}}\n',
    ])));
    const etapas: Etapa[] = [];
    const previas: string[] = [];
    const { chat } = await api.turno("c1", { type: "fala", text: "frações" }, undefined, (texto) => previas.push(texto), (etapa) => etapas.push(etapa));
    expect(chat.id).toBe("c1");
    expect(previas).toEqual(["Um meio"]);
    expect(etapas).toEqual([
      { id: "entender" },
      { id: "buscar", detalhe: "frações" },
      { id: "buscar" },
      { id: "escrever" },
      { id: "revisar", detalhe: "com 2 fontes" },
    ]);
  });

  it("só onEtapa já pede o fluxo, e erro na tela não derruba o turno", async () => {
    const chamada = vi.fn(async (_url: string, init: RequestInit) => {
      expect((init.headers as Record<string, string>).Accept).toBe("application/x-ndjson");
      return fluxo(['{"type":"etapa","etapa":{"id":"entender"}}\n{"type":"final","chat":{"id":"c2"}}\n']);
    });
    vi.stubGlobal("fetch", chamada);
    const { chat } = await api.turno("c2", { type: "fala", text: "átomo" }, undefined, undefined, () => {
      throw new Error("tela");
    });
    expect(chat.id).toBe("c2");
    expect(chamada).toHaveBeenCalledOnce();
  });

  it("sem callbacks continua com JSON simples", async () => {
    const chamada = vi.fn(async (_url: string, init: RequestInit) => {
      expect(init.headers).toEqual({ "Content-Type": "application/json" });
      return Response.json({ chat: { id: "c3" } });
    });
    vi.stubGlobal("fetch", chamada);
    const { chat } = await api.turno("c3", { type: "fala", text: "átomo" });
    expect(chat.id).toBe("c3");
  });

  it("erro depois de etapas ainda chega como ErroApi", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => fluxo([
      '{"type":"etapa","etapa":{"id":"entender"}}\n',
      '{"type":"error","status":503,"error":{"code":"INTERNO","message":"Não salvei."}}\n',
    ])));
    const etapas: Etapa[] = [];
    await expect(api.turno("c1", { type: "fala", text: "x" }, undefined, undefined, (etapa) => etapas.push(etapa)))
      .rejects.toMatchObject({ codigo: "INTERNO", status: 503 });
    expect(etapas).toEqual([{ id: "entender" }]);
  });
});
