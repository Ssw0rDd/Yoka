import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Cancelado } from "./cancelamento";

const { criar, cliente } = vi.hoisted(() => ({ criar: vi.fn(), cliente: vi.fn() }));
vi.mock("openai", () => ({
  default: class {
    chat = { completions: { create: criar } };
    constructor(opcoes: unknown) { cliente(opcoes); }
  },
}));

import { criarChamadaKafox, escolherChamada, vigiaDoStream } from "./kafox";

const chaveAnterior = process.env.KAFOX_API_KEY;
const ambienteAnterior = process.env.NODE_ENV;

beforeEach(() => { criar.mockReset(); cliente.mockReset(); });
afterEach(() => {
  if (chaveAnterior === undefined) delete process.env.KAFOX_API_KEY;
  else process.env.KAFOX_API_KEY = chaveAnterior;
  if (ambienteAnterior === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = ambienteAnterior;
});

it("envia ao gateway Kafox os modelos e repassa os trechos da resposta", async () => {
  criar.mockResolvedValue({
    async *[Symbol.asyncIterator]() {
      yield { choices: [{ delta: { content: '{"explanation":"Um' } }] };
      yield { choices: [{ delta: { content: ' meio"}' } }] };
    },
  });
  const vistos: string[] = [];
  const texto = await criarChamadaKafox("chave-de-teste")(
    "deepseek-freemium (free)",
    [{ role: "user", content: "frações" }],
    { prazoMs: 5000, onPartial: (parcial) => vistos.push(parcial) },
  );
  expect(cliente).toHaveBeenCalledWith(expect.objectContaining({
    apiKey: "chave-de-teste",
    baseURL: "https://api.kafox.dev/v1",
  }));
  expect(criar).toHaveBeenCalledWith(expect.objectContaining({
    model: "deepseek-freemium (free)",
    stream: true,
    messages: [{ role: "user", content: "frações" }],
  }), expect.any(Object));
  expect(texto).toBe('{"explanation":"Um meio"}');
  expect(vistos).toEqual(['{"explanation":"Um', '{"explanation":"Um meio"}']);
});

it("recusa um modelo fora do catálogo gratuito antes de chamar a rede", async () => {
  await expect(criarChamadaKafox("chave-de-teste")(
    "modelo-inventado", [{ role: "user", content: "frações" }], { prazoMs: 5000 },
  )).rejects.toThrow("modelo não permitido");
  expect(criar).not.toHaveBeenCalled();
});

it("não aceita resposta parcial quando o stream termina com erro", async () => {
  criar.mockResolvedValue({
    async *[Symbol.asyncIterator]() {
      yield { choices: [{ delta: { content: "parcial" } }] };
      yield { error: { message: "provedor indisponível", type: "api_error", code: "upstream_error" } };
    },
  });
  await expect(criarChamadaKafox("chave-de-teste")(
    "kafox-free", [{ role: "user", content: "frações" }], { prazoMs: 5000 },
  )).rejects.toThrow("provedor indisponível");
});

it("interrompe o turno cancelado durante o stream", async () => {
  criar.mockResolvedValue({
    async *[Symbol.asyncIterator]() {
      yield { choices: [{ delta: { content: "parcial" } }] };
    },
  });
  const controle = new AbortController();
  await expect(criarChamadaKafox("chave-de-teste")(
    "kafox-free", [{ role: "user", content: "frações" }],
    { prazoMs: 5000, signal: controle.signal, onPartial: () => controle.abort() },
  )).rejects.toBeInstanceOf(Cancelado);
});

it("não chama a rede sem chave e não permite modo local em produção", async () => {
  delete process.env.KAFOX_API_KEY;
  expect(escolherChamada()).toBeNull();
  process.env.KAFOX_API_KEY = "local";
  process.env.NODE_ENV = "production";
  expect(escolherChamada()).toBeNull();
  expect(cliente).not.toHaveBeenCalled();
});

it("permite demonstração local fora de produção e repassa cancelamento", async () => {
  process.env.KAFOX_API_KEY = "local";
  process.env.NODE_ENV = "test";
  const chamar = escolherChamada();
  expect(chamar).toEqual(expect.any(Function));
  const controle = new AbortController();
  const resposta = chamar!(
    "kafox-free",
    [
      { role: "system", content: "Função: escrita" },
      { role: "user", content: "<aluno>fotossíntese</aluno>" },
    ],
    { prazoMs: 1000, signal: controle.signal },
  );
  controle.abort();
  await expect(resposta).rejects.toBeInstanceOf(Cancelado);
});

describe("vigia do stream", () => {
  afterEach(() => vi.useRealTimers());

  it("sem nenhum pedaço, corta no prazo da tentativa", () => {
    vi.useFakeTimers();
    const vigia = vigiaDoStream({ prazoMs: 100, tetoMs: 1_000, ociosoMs: 50 });
    vi.advanceTimersByTime(99);
    expect(vigia.signal.aborted).toBe(false);
    vi.advanceTimersByTime(2);
    expect(vigia.signal.aborted).toBe(true);
    expect(vigia.motivo()).toBe("prazo");
    vigia.parar();
  });

  it("stream vivo passa do prazo; para só se ficar parado ou bater no teto", () => {
    vi.useFakeTimers();
    const vigia = vigiaDoStream({ prazoMs: 100, tetoMs: 400, ociosoMs: 50 });
    for (let passo = 0; passo < 6; passo += 1) {
      vi.advanceTimersByTime(40);
      vigia.vivo();
    }
    expect(vigia.signal.aborted).toBe(false);
    vi.advanceTimersByTime(51);
    expect(vigia.signal.aborted).toBe(true);
    expect(vigia.motivo()).toBe("ocioso");
    vigia.parar();

    const teto = vigiaDoStream({ prazoMs: 100, tetoMs: 400, ociosoMs: 50 });
    for (let passo = 0; passo < 11; passo += 1) {
      vi.advanceTimersByTime(40);
      teto.vivo();
    }
    expect(teto.signal.aborted).toBe(true);
    expect(teto.motivo()).toBe("teto");
    teto.parar();
  });

  it("um stream lento mas saudável chega ao fim mesmo passando do prazo da tentativa", async () => {
    criar.mockResolvedValue({
      async *[Symbol.asyncIterator]() {
        for (const parte of ["{", '"a"', ":", "1}"]) {
          await new Promise((resolver) => setTimeout(resolver, 25));
          yield { choices: [{ delta: { content: parte } }] };
        }
      },
    });
    const texto = await criarChamadaKafox("chave-de-teste")(
      "kafox-free", [{ role: "user", content: "frações" }], { prazoMs: 40, tetoMs: 5_000 },
    );
    expect(texto).toBe('{"a":1}');
  });

  it("sem resposta dentro do prazo, a falha diz que foi prazo", async () => {
    criar.mockImplementation((_corpo: unknown, opcoes: { signal: AbortSignal }) => new Promise((_resolver, rejeitar) => {
      opcoes.signal.addEventListener("abort", () => rejeitar(new Error("Request was aborted.")));
    }));
    await expect(criarChamadaKafox("chave-de-teste")(
      "kafox-free", [{ role: "user", content: "frações" }], { prazoMs: 20 },
    )).rejects.toThrow(/timed out/);
  });
});
