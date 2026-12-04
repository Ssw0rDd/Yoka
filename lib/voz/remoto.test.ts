import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { falarTexto } from "./remoto";

// Chaves de mentira, só para o teste conferir que nunca vão parar no log nem no corpo.
const CHAVE_FISH = "fish-chave-de-teste-123";
const CHAVE_ELEVEN = "eleven-chave-de-teste-456";
const NOMES = ["FISH_API_KEY", "FISH_VOICE_ID", "ELEVENLABS_API_KEY", "ELEVENLABS_VOICE_ID"] as const;

type Pedido = { url: string; corpo: { text: string } & Record<string, unknown>; headers: Record<string, string> };

let antes: Partial<Record<(typeof NOMES)[number], string | undefined>> = {};
let pedidos: Pedido[] = [];
let logs: string[] = [];

function guardarFetch(resposta: (url: string) => Response) {
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    pedidos.push({ url, corpo: JSON.parse(String(init.body)), headers: init.headers as Record<string, string> });
    return resposta(url);
  }));
}

beforeEach(() => {
  antes = Object.fromEntries(NOMES.map((nome) => [nome, process.env[nome]]));
  for (const nome of NOMES) delete process.env[nome];
  pedidos = [];
  logs = [];
  for (const nivel of ["log", "warn", "error", "info"] as const) {
    vi.spyOn(console, nivel).mockImplementation((...args: unknown[]) => { logs.push(args.map(String).join(" ")); });
  }
});

afterEach(() => {
  for (const nome of NOMES) {
    if (antes[nome] === undefined) delete process.env[nome];
    else process.env[nome] = antes[nome];
  }
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("leitura em voz com expressão", () => {
  it("Fish recebe as marcas dele: [whisper] e [emphasis]", async () => {
    process.env.FISH_API_KEY = CHAVE_FISH;
    guardarFetch(() => new Response(new Uint8Array([1, 2, 3])));
    const audio = await falarTexto("[sussurro] Olha só. A raiz é [enfase]sete[/enfase]. [shouts] Fim.");
    expect(audio.byteLength).toBe(3);
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]!.url).toBe("https://api.fish.audio/v1/tts");
    expect(pedidos[0]!.corpo.text).toBe("[whisper] Olha só. A raiz é [emphasis] sete. Fim.");
    expect(pedidos[0]!.corpo.text).not.toMatch(/\[(?:sussurro|enfase|\/enfase|shouts)\]/);
    expect(JSON.stringify(pedidos[0]!.corpo)).not.toContain(CHAVE_FISH);
  });

  it("Fish falhou: ElevenLabs recebe [whispers] e a ênfase em caixa alta", async () => {
    process.env.FISH_API_KEY = CHAVE_FISH;
    process.env.ELEVENLABS_API_KEY = CHAVE_ELEVEN;
    process.env.ELEVENLABS_VOICE_ID = "voz-teste";
    guardarFetch((url) => (url.includes("fish.audio") ? new Response("erro", { status: 500 }) : new Response(new Uint8Array([9]))));
    await falarTexto("[sussurro] Olha só. A raiz é [enfase]sete[/enfase].");
    expect(pedidos.map((pedido) => new URL(pedido.url).host)).toEqual(["api.fish.audio", "api.elevenlabs.io"]);
    expect(pedidos[1]!.corpo.text).toBe("[whispers] Olha só. A raiz é SETE.");
    for (const pedido of pedidos) {
      expect(JSON.stringify(pedido.corpo)).not.toMatch(new RegExp(`${CHAVE_FISH}|${CHAVE_ELEVEN}`));
    }
    expect(logs.join("\n")).not.toMatch(new RegExp(`${CHAVE_FISH}|${CHAVE_ELEVEN}`));
  });

  it("o teto de 600 conta o que se ouve: as marcas não comem a fala", async () => {
    process.env.ELEVENLABS_API_KEY = CHAVE_ELEVEN;
    process.env.ELEVENLABS_VOICE_ID = "voz-teste";
    guardarFetch(() => new Response(new Uint8Array([1])));
    const fala = `[calma] ${"[enfase]um[/enfase] ".repeat(3)}${"b".repeat(570)}.`;
    await falarTexto(fala);
    const enviado = pedidos[0]!.corpo.text;
    expect(enviado.startsWith("[calm] UM UM UM ")).toBe(true);
    expect(enviado.endsWith(`${"b".repeat(570)}.`)).toBe(true);
  });

  it("texto só de marca não chama provedor nenhum", async () => {
    process.env.FISH_API_KEY = CHAVE_FISH;
    guardarFetch(() => new Response(new Uint8Array([1])));
    await expect(falarTexto("[sussurro] [enfase][/enfase]")).rejects.toThrow();
    expect(pedidos).toHaveLength(0);
  });
});
