import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Cancelado } from "./cancelamento";

// Cada cliente falso repassa a chave com que foi criado, para o teste saber quem atendeu.
const { criar } = vi.hoisted(() => ({ criar: vi.fn() }));
vi.mock("openai", () => ({
  default: class {
    chat: { completions: { create: (...args: unknown[]) => unknown } };
    constructor(opcoes: { apiKey: string }) {
      this.chat = { completions: { create: (...args: unknown[]) => criar(opcoes.apiKey, ...args) } };
    }
  },
}));

import { chavesKafox, criarChamadaKafox } from "./kafox";

const MODELO = "kafox-free";
const msgs = [{ role: "user" as const, content: "frações" }];

function stream(texto: string) {
  return {
    async *[Symbol.asyncIterator]() {
      yield { choices: [{ delta: { content: texto } }] };
    },
  };
}

function falhaHttp(status: number, retryAfter?: string) {
  return Object.assign(new Error(`${status} barrada`), {
    status,
    headers: new Headers(retryAfter ? { "retry-after": retryAfter } : {}),
  });
}

let avisos: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  criar.mockReset();
  avisos = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => avisos.mockRestore());

// As chaves vivem no módulo durante o processo; cada teste usa nomes próprios para não herdar descanso.
let serie = 0;
const novas = (n: number) => {
  serie += 1;
  return Array.from({ length: n }, (_, i) => `t${serie}-chave${i + 1}`);
};

it("lê várias chaves de KAFOX_API_KEY e KAFOX_API_KEYS, sem repetir", () => {
  expect(chavesKafox({ KAFOX_API_KEY: " a, b ;c\nd " } as NodeJS.ProcessEnv)).toEqual(["a", "b", "c", "d"]);
  expect(chavesKafox({ KAFOX_API_KEYS: "x,y", KAFOX_API_KEY: "y,z" } as NodeJS.ProcessEnv)).toEqual(["x", "y", "z"]);
  expect(chavesKafox({} as NodeJS.ProcessEnv)).toEqual([]);
});

it("reparte chamadas simultâneas entre as chaves", async () => {
  const [a, b, c] = novas(3);
  const usadas: string[] = [];
  criar.mockImplementation(async (chave: string) => {
    usadas.push(chave);
    await new Promise((r) => setTimeout(r, 5));
    return stream("ok");
  });
  const chamar = criarChamadaKafox([a!, b!, c!]);
  await Promise.all(Array.from({ length: 6 }, () => chamar(MODELO, msgs, { prazoMs: 5000 })));
  expect(new Set(usadas)).toEqual(new Set([a, b, c]));
  for (const chave of [a, b, c]) expect(usadas.filter((u) => u === chave)).toHaveLength(2);
});

it("com 429 numa chave, a mesma chamada responde pela próxima e a barrada descansa", async () => {
  const [a, b] = novas(2);
  const usadas: string[] = [];
  criar.mockImplementation(async (chave: string) => {
    usadas.push(chave);
    if (chave === a) throw falhaHttp(429, "30");
    return stream(`resposta de ${chave}`);
  });
  const chamar = criarChamadaKafox([a!, b!]);
  const primeira = await chamar(MODELO, msgs, { prazoMs: 5000 });
  expect(primeira).toBe(`resposta de ${b}`);
  usadas.length = 0;
  // Enquanto a chave A descansa, as próximas nem tentam nela.
  for (let i = 0; i < 4; i++) await chamar(MODELO, msgs, { prazoMs: 5000 });
  expect(usadas).toEqual([b, b, b, b]);
  expect(avisos).toHaveBeenCalledWith(expect.stringMatching(/chave 1 de 2 descansando 30 s em kafox-free \(HTTP 429\)/));
});

it("429 em duas chaves no mesmo modelo para o rodízio e marca o limite como do modelo", async () => {
  const chaves = novas(6);
  const vistos: string[] = [];
  criar.mockImplementation(async (chave: string, corpo: { model: string }) => {
    vistos.push(`${corpo.model}@${chave}`);
    if (corpo.model === MODELO) throw falhaHttp(429, "30");
    return stream("ok");
  });
  const chamar = criarChamadaKafox(chaves);
  await expect(chamar(MODELO, msgs, { prazoMs: 5000 })).rejects.toMatchObject({ status: 429, limiteDoModelo: true });
  // Duas tentativas, não seis: as outras quatro chaves bateriam no mesmo limite.
  expect(vistos).toHaveLength(2);
  expect(avisos).toHaveBeenCalledWith(expect.stringMatching(/kafox-free: 429 em 2 chaves; limite do modelo/));
  // O descanso vale só para aquele modelo: outro modelo segue nas mesmas chaves.
  await expect(chamar("qwen/qwen3.8-27b (free)", msgs, { prazoMs: 5000 })).resolves.toBe("ok");
});

it("chave recusada (401/402/403) sai do rodízio e as outras seguem", async () => {
  const [a, b] = novas(2);
  const usadas: string[] = [];
  criar.mockImplementation(async (chave: string) => {
    usadas.push(chave);
    if (chave === a) throw falhaHttp(401);
    return stream("ok");
  });
  const chamar = criarChamadaKafox([a!, b!]);
  for (let i = 0; i < 4; i++) await expect(chamar(MODELO, msgs, { prazoMs: 5000 })).resolves.toBe("ok");
  expect(usadas.filter((u) => u === a).length).toBeLessThanOrEqual(1);
  expect(avisos).toHaveBeenCalledWith(expect.stringMatching(/descansando 1800 s \(HTTP 401\)/));
});

it("com todas as chaves barradas, devolve o 429 para o gateway decidir", async () => {
  const [a, b] = novas(2);
  criar.mockImplementation(async () => { throw falhaHttp(429); });
  const chamar = criarChamadaKafox([a!, b!]);
  await expect(chamar(MODELO, msgs, { prazoMs: 5000 })).rejects.toMatchObject({ status: 429 });
  expect(criar).toHaveBeenCalledTimes(2);
  // Todas descansando: a chamada seguinte ainda tenta uma vez, na que volta antes, em vez de falhar sem rede.
  criar.mockClear();
  await expect(chamar(MODELO, msgs, { prazoMs: 5000 })).rejects.toMatchObject({ status: 429 });
  expect(criar).toHaveBeenCalledTimes(1);
});

it("erro que não é da chave (5xx, prazo) não troca de chave", async () => {
  const [a, b] = novas(2);
  criar.mockImplementation(async () => { throw falhaHttp(503); });
  const chamar = criarChamadaKafox([a!, b!]);
  await expect(chamar(MODELO, msgs, { prazoMs: 5000 })).rejects.toMatchObject({ status: 503 });
  expect(criar).toHaveBeenCalledTimes(1);
});

describe("limite de requisições por chave", () => {
  afterEach(() => {
    delete process.env.KAFOX_LIMITE_MINUTO;
    delete process.env.KAFOX_LIMITE_HORA;
    vi.useRealTimers();
  });

  it("reparte pelo limite por minuto e, com todas cheias, devolve 429 sem chamar a rede", async () => {
    process.env.KAFOX_LIMITE_MINUTO = "2";
    const [a, b] = novas(2);
    const usadas: string[] = [];
    criar.mockImplementation(async (chave: string) => {
      usadas.push(chave);
      return stream("ok");
    });
    const chamar = criarChamadaKafox([a!, b!]);
    // Uma de cada vez: sem carga para desempatar, quem decide é a vaga no minuto.
    for (let i = 0; i < 4; i++) await expect(chamar(MODELO, msgs, { prazoMs: 5000 })).resolves.toBe("ok");
    expect(usadas.filter((u) => u === a)).toHaveLength(2);
    expect(usadas.filter((u) => u === b)).toHaveLength(2);
    // A quinta acharia vaga só daqui a ~1 minuto, longe demais para esperar.
    await expect(chamar(MODELO, msgs, { prazoMs: 5000 })).rejects.toMatchObject({ status: 429 });
    expect(criar).toHaveBeenCalledTimes(4);
    expect(avisos).toHaveBeenCalledWith(expect.stringMatching(/no limite de requisições; volta em \d+ s/));
  });

  it("vale também o limite por hora", async () => {
    process.env.KAFOX_LIMITE_HORA = "1";
    const [a] = novas(1);
    criar.mockImplementation(async () => stream("ok"));
    const chamar = criarChamadaKafox(a!);
    await expect(chamar(MODELO, msgs, { prazoMs: 5000 })).resolves.toBe("ok");
    await expect(chamar(MODELO, msgs, { prazoMs: 5000 })).rejects.toMatchObject({ status: 429 });
    expect(criar).toHaveBeenCalledTimes(1);
  });

  it("espera a vaga quando ela abre em poucos segundos, em vez de tomar 429", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    vi.setSystemTime(new Date("2026-12-06T12:00:00Z"));
    process.env.KAFOX_LIMITE_MINUTO = "1";
    const [a] = novas(1);
    criar.mockImplementation(async () => stream("ok"));
    const chamar = criarChamadaKafox(a!);
    await expect(chamar(MODELO, msgs, { prazoMs: 5000 })).resolves.toBe("ok");
    // 50 s depois, a vaga do minuto abre em 10 s: dentro da espera aceita.
    vi.setSystemTime(new Date("2026-12-06T12:00:50Z"));
    let pronta = false;
    const segunda = chamar(MODELO, msgs, { prazoMs: 5000 }).then((texto) => { pronta = true; return texto; });
    await vi.advanceTimersByTimeAsync(9_000);
    expect(pronta).toBe(false);
    expect(criar).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_500);
    await expect(segunda).resolves.toBe("ok");
    expect(criar).toHaveBeenCalledTimes(2);
  });

  it("cancelar durante a espera pela vaga corta a chamada", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    vi.setSystemTime(new Date("2026-12-06T12:00:00Z"));
    process.env.KAFOX_LIMITE_MINUTO = "1";
    const [a] = novas(1);
    criar.mockImplementation(async () => stream("ok"));
    const chamar = criarChamadaKafox(a!);
    await chamar(MODELO, msgs, { prazoMs: 5000 });
    vi.setSystemTime(new Date("2026-12-06T12:00:50Z"));
    const controle = new AbortController();
    const segunda = chamar(MODELO, msgs, { prazoMs: 5000, signal: controle.signal });
    await vi.advanceTimersByTimeAsync(1_000);
    controle.abort();
    await expect(segunda).rejects.toBeInstanceOf(Cancelado);
    expect(criar).toHaveBeenCalledTimes(1);
  });
});

it("com uma chave só, o 429 volta como antes e não enche o log", async () => {
  const [a] = novas(1);
  criar.mockImplementation(async () => { throw falhaHttp(429); });
  const chamar = criarChamadaKafox(a!);
  await expect(chamar(MODELO, msgs, { prazoMs: 5000 })).rejects.toMatchObject({ status: 429 });
  expect(criar).toHaveBeenCalledTimes(1);
  expect(avisos).not.toHaveBeenCalled();
});
