import { afterEach, expect, it, vi } from "vitest";
import { criarChamadaKafox } from "./kafox";
import { completeRole } from "./gateway";

afterEach(() => vi.unstubAllGlobals());

it("envia Bearer e modelo gratuito ao endpoint real pelo SDK, sem acessar a rede", async () => {
  const enviar = vi.fn(async (entrada: RequestInfo | URL, opcoes?: RequestInit) => {
    const pedido = new Request(entrada, opcoes);
    expect(pedido.url).toBe("https://api.kafox.dev/v1/chat/completions");
    expect(pedido.method).toBe("POST");
    expect(pedido.headers.get("authorization")).toBe("Bearer chave-de-teste");
    const corpo = await pedido.json();
    expect(corpo.model).toBe("kafox-free");
    expect(corpo.stream).toBe(true);
    return new Response(
      'data: {"id":"teste","object":"chat.completion.chunk","created":1,"model":"kafox-free","choices":[{"index":0,"delta":{"content":"{\\"ok\\":true}"},"finish_reason":null}]}\n\ndata: [DONE]\n\n',
      { status: 200, headers: { "content-type": "text/event-stream" } },
    );
  });
  vi.stubGlobal("fetch", enviar);
  const texto = await criarChamadaKafox("chave-de-teste")(
    "kafox-free", [{ role: "user", content: "frações" }], { prazoMs: 5000 },
  );
  expect(texto).toBe('{"ok":true}');
  expect(enviar).toHaveBeenCalledOnce();
});

it("erro 429 vindo por SSE não tenta outro modelo da mesma cota", async () => {
  const enviar = vi.fn(async () => new Response(
    'data: {"error":{"type":"api_error","code":429,"message":"Cota diária esgotada"}}\n\ndata: [DONE]\n\n',
    { status: 200, headers: { "content-type": "text/event-stream" } },
  ));
  vi.stubGlobal("fetch", enviar);
  await expect(completeRole(
    "triagem", [{ role: "user", content: "frações" }], criarChamadaKafox("chave-de-teste"),
    { esperar: async () => {}, quarentena: new Map(), aviso: () => {} },
  )).rejects.toThrow("Cota diária esgotada");
  expect(enviar).toHaveBeenCalledTimes(2);
});
