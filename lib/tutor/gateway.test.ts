import { describe, expect, it } from "vitest";
import { Cancelado } from "./cancelamento";
import {
  CADEIAS,
  CADEIA_VOZ,
  CATALOGO,
  PRAZOS,
  PRAZO_VOZ,
  QUARENTENA_SUMIU_MS,
  cadeiaDe,
  completeRole,
  modeloSumiu,
  type OpcoesChamada,
  type OpcoesGateway,
  type UsoModelo,
} from "./gateway";
import { MODELOS } from "./modelos";

// Lista gratuita de texto conferida em https://kafox.dev/api/public/pricing (dezembro de 2026).
const GRATUITOS = [
  "kafox-free",
  "deepseek-freemium (free)",
  "nvidia/nemotron-3.5-bolt-e4b (free)",
  "nvidia/nemotron-3.5-super-vl-120b-a12b (free)",
  "minimax-m3.1-flash:free",
  "caw/glm-5.3-flash-thinking:free",
  "openai/gpt-oss-120b (free)",
  "openai/gpt-oss-20b (free)",
  "qwen/qwen3.8-27b (free)",
  "allam-2-7b (free)",
  "nvidia/nemotron-3.5-lightning-30b-a3b (free)",
  "openrouter/free (free)",
  "nvidia/nemotron-3.5-lightning:free",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
  "glm-4.5-flash (free)",
];

const RAPIDO_1 = "openai/gpt-oss-20b (free)";
const RAPIDO_2 = "nvidia/nemotron-3.5-lightning-30b-a3b (free)";
const ESCRITA_1 = "openai/gpt-oss-120b (free)";
const ESCRITA_2 = "qwen/qwen3.8-27b (free)";

// Cada teste tem a própria quarentena e não espera de verdade.
function opcoes(extra: OpcoesGateway = {}): OpcoesGateway {
  return { quarentena: new Map(), esperar: async () => {}, aviso: () => {}, ...extra };
}

describe("catálogo e cadeias", () => {
  it("só usa IDs da lista gratuita atual da Kafox, sem os modelos que saíram", () => {
    for (const modelo of CATALOGO) expect(GRATUITOS).toContain(modelo);
    expect(CATALOGO).not.toContain("command-a-plus-05-2026 (free)");
    expect(CATALOGO).not.toContain("glm-5.3-flash (free)");
    // A visão é a exceção: o roteador kafox-free não tem visão ("vision": false na tabela da Kafox)
    // e pode cair num modelo que não enxerga a imagem.
    const { visao, ...comRoteador } = CADEIAS;
    for (const cadeia of [...Object.values(comRoteador), ...MODELOS.map((modelo) => modelo.cadeia)]) {
      expect(cadeia.at(-1)).toBe("kafox-free");
      expect(new Set(cadeia).size).toBe(cadeia.length);
      for (const modelo of cadeia) expect(CATALOGO).toContain(modelo);
    }
    expect(visao).not.toContain("kafox-free");
    expect(new Set(visao).size).toBe(visao.length);
    for (const modelo of visao) expect(CATALOGO).toContain(modelo);
  });

  it("bastidor usa modelos rápidos", () => {
    for (const funcao of ["triagem", "pesquisa", "memoria", "mapa"] as const) {
      expect(CADEIAS[funcao]).toEqual([RAPIDO_1, RAPIDO_2, ESCRITA_1, "kafox-free"]);
    }
  });

  it("o nível escolhido muda só as funções que a pessoa lê", () => {
    const max = MODELOS.find((modelo) => modelo.id === "yoka-max")!.cadeia;
    for (const funcao of ["escrita", "prova", "correcao", "cartoes", "desafio", "resumo", "explicar_de_volta"] as const) {
      expect(cadeiaDe(funcao, "yoka-max")).toEqual(max);
    }
    expect(cadeiaDe("triagem", "yoka-max")).toEqual(CADEIAS.triagem);
    expect(cadeiaDe("memoria", "yoka-max")).toEqual(CADEIAS.memoria);
    expect(cadeiaDe("escrita")).toEqual(CADEIAS.escrita);
  });

  it("prazos de chat: rápidos no bastidor, mais folga para escrever, prova e correção", () => {
    for (const funcao of ["triagem", "pesquisa", "memoria", "mapa"] as const) {
      expect(PRAZOS[funcao].tentativaMs).toBeGreaterThanOrEqual(15_000);
      expect(PRAZOS[funcao].tentativaMs).toBeLessThanOrEqual(45_000);
    }
    for (const funcao of ["escrita", "prova", "correcao"] as const) {
      expect(PRAZOS[funcao].tentativaMs).toBeGreaterThanOrEqual(60_000);
      expect(PRAZOS[funcao].tentativaMs).toBeLessThanOrEqual(75_000);
    }
    for (const prazo of Object.values(PRAZOS)) {
      expect(prazo.totalMs).toBeGreaterThanOrEqual(prazo.tentativaMs);
      expect(prazo.tetoMs).toBeGreaterThanOrEqual(prazo.tentativaMs);
    }
  });
});

describe("gateway", () => {
  it("reinicia a prévia quando troca de modelo após uma falha", async () => {
    const vistos: string[] = [];
    const texto = await completeRole(
      "escrita",
      [],
      async (modelo, _mensagens, chamada) => {
        chamada?.onPartial?.(modelo === ESCRITA_1 ? "rascunho antigo" : "rascunho novo");
        if (modelo === ESCRITA_1) throw new Error("timed out");
        return "resposta completa";
      },
      opcoes({ onPartial: (parcial) => vistos.push(parcial) }),
    );
    expect(texto).toBe("resposta completa");
    expect(vistos).toEqual(["", "rascunho antigo", "", "rascunho novo"]);
  });

  it("resposta vazia passa direto ao próximo modelo, sem repetir o mesmo", async () => {
    const vistos: string[] = [];
    const texto = await completeRole(
      "escrita",
      [],
      async (modelo) => {
        vistos.push(modelo);
        if (modelo === ESCRITA_1) throw new Error("resposta vazia");
        return "texto alternativo";
      },
      opcoes(),
    );
    expect(texto).toBe("texto alternativo");
    expect(vistos).toEqual([ESCRITA_1, ESCRITA_2]);
  });

  it("resposta fora do formato não derruba o turno: o próximo modelo responde", async () => {
    const vistos: string[] = [];
    const avisos: string[] = [];
    const quarentena = new Map<string, number>();
    const texto = await completeRole(
      "prova",
      [],
      async (modelo) => {
        vistos.push(modelo);
        return modelo === ESCRITA_1 ? "Claro! Aqui vai a prova: {quebrado" : '{"ready":true}';
      },
      opcoes({ quarentena, aviso: (linha) => avisos.push(linha), aceitar: (bruto) => bruto.startsWith("{") }),
    );
    expect(texto).toBe('{"ready":true}');
    expect(vistos).toEqual([ESCRITA_1, ESCRITA_2]);
    expect(avisos).toEqual([`[gateway] prova ${ESCRITA_1}: formato`]);
    expect(quarentena.size).toBe(0);
  });

  it("usa a cadeia do nível escolhido na escrita e a rápida no bastidor", async () => {
    const vistos: string[] = [];
    const chamar = async (modelo: string) => {
      vistos.push(modelo);
      return "ok";
    };
    await completeRole("escrita", [], chamar, opcoes({ modelo: "yoka-max" }));
    await completeRole("triagem", [], chamar, opcoes({ modelo: "yoka-max" }));
    expect(vistos).toEqual(["deepseek-freemium (free)", RAPIDO_1]);
  });

  it("registra cada tentativa com função, modelo, tempo, resultado e nível, sem texto", async () => {
    let relogio = 0;
    const usos: UsoModelo[] = [];
    await completeRole(
      "escrita",
      [{ role: "user", content: "segredo do aluno" }],
      async (modelo) => {
        relogio += modelo === "openai/gpt-oss-20b (free)" ? 1_500 : 800;
        if (modelo === "openai/gpt-oss-20b (free)") throw new Error("503 indisponível");
        return "resposta do modelo";
      },
      opcoes({ agora: () => relogio, modelo: "yoka-leve", registrar: (uso) => usos.push(uso) }),
    );
    expect(usos).toEqual([
      { funcao: "escrita", modelo: "openai/gpt-oss-20b (free)", ms: 1_500, ok: false, nivel: "yoka-leve" },
      { funcao: "escrita", modelo: "openai/gpt-oss-20b (free)", ms: 1_500, ok: false, nivel: "yoka-leve" },
      { funcao: "escrita", modelo: RAPIDO_2, ms: 800, ok: true, nivel: "yoka-leve" },
    ]);
    const bastidor: UsoModelo[] = [];
    await completeRole("memoria", [], async () => "ok", opcoes({ modelo: "yoka-leve", registrar: (uso) => bastidor.push(uso) }));
    expect(bastidor[0]!.nivel).toBeNull();
    expect(JSON.stringify([...usos, ...bastidor])).not.toMatch(/segredo|resposta do modelo/);
  });

  it("escrita da voz usa a cadeia rápida da voz, seja qual for o nível, e registra o rótulo voz", async () => {
    expect(CADEIA_VOZ).toEqual([ESCRITA_1, ESCRITA_2, RAPIDO_1, "kafox-free"]);
    for (const modelo of CADEIA_VOZ) expect(CATALOGO).toContain(modelo);
    for (const nivel of ["yoka-leve", "yoka-max"] as const) {
      const vistos: { modelo: string; prazoMs: number }[] = [];
      const usos: UsoModelo[] = [];
      await completeRole(
        "escrita",
        [],
        async (modelo, _mensagens, chamada) => {
          vistos.push({ modelo, prazoMs: chamada!.prazoMs });
          if (modelo === ESCRITA_1) throw new Error("timed out");
          return "ok";
        },
        opcoes({ modelo: nivel, voz: true, registrar: (uso) => usos.push(uso) }),
      );
      expect(vistos.map((visto) => visto.modelo)).toEqual([ESCRITA_1, ESCRITA_2]);
      expect(vistos[0]!.prazoMs).toBe(PRAZO_VOZ.tentativaMs);
      expect(usos.map((uso) => uso.nivel)).toEqual(["voz", "voz"]);
    }
    expect(PRAZO_VOZ.tentativaMs).toBeLessThan(PRAZOS.escrita.tentativaMs);
    // voz só muda a escrita: memória da voz continua na cadeia rápida do bastidor.
    const bastidor: string[] = [];
    await completeRole("memoria", [], async (modelo) => { bastidor.push(modelo); return "ok"; }, opcoes({ voz: true }));
    expect(bastidor).toEqual([RAPIDO_1]);
    expect(cadeiaDe("escrita", "yoka-max", true)).toEqual(CADEIA_VOZ);
    expect(cadeiaDe("prova", "yoka-max", true)).toEqual(cadeiaDe("prova", "yoka-max"));
  });

  it("falha no registro de uso não derruba a resposta", async () => {
    const texto = await completeRole("triagem", [], async () => "ok", opcoes({ registrar: () => { throw new Error("disco"); } }));
    expect(texto).toBe("ok");
  });

  it("cancelamento não vira registro de falha", async () => {
    const usos: UsoModelo[] = [];
    await expect(completeRole("triagem", [], async () => { throw new Cancelado(); }, opcoes({ registrar: (uso) => usos.push(uso) })))
      .rejects.toBeInstanceOf(Cancelado);
    expect(usos).toEqual([]);
  });

  it("memória e mapa esperam na fila atrás do que a pessoa lê", async () => {
    const prioridades: Record<string, number | undefined> = {};
    for (const funcao of ["escrita", "memoria", "mapa"] as const) {
      await completeRole(funcao, [], async (_modelo, _mensagens, chamada) => {
        prioridades[funcao] = chamada?.prioridade;
        return "ok";
      }, opcoes({ prioridade: 1 }));
    }
    expect(prioridades.escrita).toBe(1);
    expect(prioridades.memoria).toBeLessThan(1);
    expect(prioridades.mapa).toBeLessThan(1);
  });

  it("429 de todas as chaves num modelo passa para o próximo modelo, sem esperar", async () => {
    const vistos: string[] = [];
    const esperas: number[] = [];
    const quarentena = new Map<string, number>();
    const texto = await completeRole("triagem", [], async (modelo) => {
      vistos.push(modelo);
      if (modelo === RAPIDO_1) {
        throw Object.assign(new Error("429 limite"), {
          status: 429, limiteDoModelo: true, headers: new Headers({ "retry-after": "30" }),
        });
      }
      return "ok";
    }, opcoes({ quarentena, esperar: async (ms) => { esperas.push(ms); } }));
    expect(texto).toBe("ok");
    expect(vistos).toEqual([RAPIDO_1, CADEIAS.triagem[1]]);
    expect(esperas).toEqual([]);
    expect(quarentena.has(RAPIDO_1)).toBe(true);
  });

  it("429 espera e tenta uma vez sem gastar a cadeia da mesma conta", async () => {
    const vistos: string[] = [];
    const esperas: number[] = [];
    await expect(completeRole(
      "escrita",
      [],
      async (modelo) => {
        vistos.push(modelo);
        throw Object.assign(new Error("429 rate limit"), { status: 429 });
      },
      opcoes({ esperar: async (ms) => { esperas.push(ms); } }),
    )).rejects.toThrow("429");
    expect(vistos).toEqual([ESCRITA_1, ESCRITA_1]);
    expect(esperas).toHaveLength(1);
  });

  it("429 com Retry-After maior que o orçamento não chama outros modelos", async () => {
    const vistos: string[] = [];
    const esperas: number[] = [];
    await expect(completeRole("triagem", [], async (modelo) => {
      vistos.push(modelo);
      throw Object.assign(new Error("429 limite compartilhado"), {
        status: 429,
        headers: new Headers({ "retry-after": "200" }),
      });
    }, opcoes({ esperar: async (ms) => { esperas.push(ms); } }))).rejects.toThrow("429");
    expect(vistos).toEqual([RAPIDO_1]);
    expect(esperas).toEqual([]);
  });

  it("429 respeita Retry-After curto antes da segunda tentativa", async () => {
    const esperas: number[] = [];
    let chamadas = 0;
    const texto = await completeRole("triagem", [], async () => {
      chamadas += 1;
      if (chamadas === 1) throw Object.assign(new Error("429"), {
        status: 429,
        headers: new Headers({ "retry-after": "2" }),
      });
      return "ok";
    }, opcoes({ esperar: async (ms) => { esperas.push(ms); } }));
    expect(texto).toBe("ok");
    expect(esperas).toEqual([2_000]);
  });

  it("cancelar o turno interrompe a espera de Retry-After", async () => {
    const controle = new AbortController();
    let iniciouEspera!: () => void;
    const entrouNaEspera = new Promise<void>((resolver) => { iniciouEspera = resolver; });
    const pedido = completeRole("triagem", [], async () => {
      throw Object.assign(new Error("429"), {
        status: 429,
        headers: new Headers({ "retry-after": "20" }),
      });
    }, opcoes({
      signal: controle.signal,
      esperar: async () => {
        iniciouEspera();
        await new Promise<void>(() => {});
      },
    }));
    await entrouNaEspera;
    controle.abort();
    await expect(pedido).rejects.toBeInstanceOf(Cancelado);
  });

  it("a segunda tentativa só sai depois de uma espera", async () => {
    const esperas: number[] = [];
    let chamadas = 0;
    await completeRole(
      "triagem",
      [],
      async () => {
        chamadas += 1;
        if (chamadas === 1) throw new Error("503 indisponível");
        return "ok";
      },
      opcoes({
        esperar: async (ms) => {
          esperas.push(ms);
        },
      }),
    );
    expect(esperas).toHaveLength(1);
    expect(esperas[0]).toBeGreaterThanOrEqual(400);
  });

  it("modelo que deu 503 duas vezes fica de fora por cinco minutos", async () => {
    let relogio = 1_000;
    const quarentena = new Map<string, number>();
    const vistos: string[] = [];
    const comFalha = async (modelo: string) => {
      vistos.push(modelo);
      if (modelo === RAPIDO_1) throw new Error("503 indisponível");
      return "ok";
    };
    const base = () => opcoes({ agora: () => relogio, quarentena });

    await completeRole("triagem", [], comFalha, base());
    expect(vistos).toEqual([RAPIDO_1, RAPIDO_1, RAPIDO_2]);

    vistos.length = 0;
    relogio += 1_000;
    await completeRole("triagem", [], comFalha, base());
    expect(vistos[0]).toBe(RAPIDO_2);

    vistos.length = 0;
    relogio += 10 * 60_000;
    await completeRole("triagem", [], comFalha, base());
    expect(vistos[0]).toBe(RAPIDO_1);
  });

  it.each([
    [Object.assign(new Error("404 Not Found"), { status: 404 })],
    [Object.assign(new Error("The model `glm-5.3-flash (free)` does not exist"), { status: 400 })],
    [Object.assign(new Error("Kafox model_not_found: modelo removido"), { code: "model_not_found" })],
    [new Error("Model is not available on the free tier anymore")],
  ])("modelo que sumiu da Kafox fica de fora por horas e o próximo responde (%s)", async (falha) => {
    let relogio = 1_000;
    const quarentena = new Map<string, number>();
    const vistos: string[] = [];
    const avisos: string[] = [];
    const chamar = async (modelo: string) => {
      vistos.push(modelo);
      if (modelo === RAPIDO_1) throw falha;
      return "ok";
    };
    const base = () => opcoes({ agora: () => relogio, quarentena, aviso: (linha) => avisos.push(linha) });
    expect(await completeRole("triagem", [], chamar, base())).toBe("ok");
    expect(vistos).toEqual([RAPIDO_1, RAPIDO_2]);
    expect(quarentena.get(RAPIDO_1)).toBe(1_000 + QUARENTENA_SUMIU_MS);
    expect(avisos).toEqual([`[gateway] triagem ${RAPIDO_1}: modelo indisponível`]);

    vistos.length = 0;
    relogio += 60 * 60_000;
    await completeRole("triagem", [], chamar, base());
    expect(vistos).toEqual([RAPIDO_2]);

    vistos.length = 0;
    relogio += QUARENTENA_SUMIU_MS;
    await completeRole("triagem", [], chamar, base());
    expect(vistos[0]).toBe(RAPIDO_1);
  });

  it("indisponibilidade passageira não conta como modelo que sumiu", () => {
    expect(modeloSumiu(Object.assign(new Error("model temporarily unavailable"), { status: 503 }))).toBe(false);
    expect(modeloSumiu(Object.assign(new Error("429 model not available, rate limit"), { status: 429 }))).toBe(false);
    expect(modeloSumiu(new Error("Service not available"))).toBe(false);
    expect(modeloSumiu(Object.assign(new Error("Not Found"), { status: 404 }))).toBe(true);
  });

  it("estouro de prazo passa ao próximo modelo, mas não põe o primeiro de castigo", async () => {
    const quarentena = new Map<string, number>();
    const vistos: string[] = [];
    const avisos: string[] = [];
    await completeRole(
      "triagem",
      [],
      async (modelo) => {
        vistos.push(modelo);
        if (modelo === RAPIDO_1) throw new Error("timed out depois de 25 s");
        return "ok";
      },
      opcoes({ quarentena, aviso: (linha) => avisos.push(linha) }),
    );
    expect(vistos).toEqual([RAPIDO_1, RAPIDO_2]);
    expect(quarentena.has(RAPIDO_1)).toBe(false);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toContain("triagem");
    expect(avisos[0]).toContain(RAPIDO_1);
  });

  it.each([400, 401, 402, 403])("HTTP %i não tenta outro modelo da mesma conta", async (status) => {
    const vistos: string[] = [];
    await expect(
      completeRole(
        "escrita",
        [],
        async (modelo) => {
          vistos.push(modelo);
          throw Object.assign(new Error(`${status} falha permanente`), { status });
        },
        opcoes(),
      ),
    ).rejects.toThrow(String(status));
    expect(vistos).toHaveLength(1);
  });

  it("o roteador gratuito responde depois das falhas dos modelos nomeados", async () => {
    const vistos: string[] = [];
    const texto = await completeRole(
      "triagem",
      [],
      async (modelo) => {
        vistos.push(modelo);
        if (modelo !== "kafox-free") throw new Error("503 indisponível");
        return "do roteador";
      },
      opcoes(),
    );
    expect(texto).toBe("do roteador");
    expect(vistos).toEqual([RAPIDO_1, RAPIDO_1, RAPIDO_2, RAPIDO_2, ESCRITA_1, ESCRITA_1, "kafox-free"]);
  });

  it("cada tentativa leva o prazo e o teto da sua função, e a correção tem mais folga que a triagem", async () => {
    const chamadas: Record<string, OpcoesChamada | undefined> = {};
    for (const funcao of ["triagem", "correcao"] as const) {
      await completeRole(
        funcao,
        [],
        async (_modelo, _mensagens, chamada) => {
          chamadas[funcao] = chamada;
          return "ok";
        },
        opcoes(),
      );
    }
    expect(chamadas.triagem?.prazoMs).toBe(PRAZOS.triagem.tentativaMs);
    expect(chamadas.correcao?.prazoMs).toBe(PRAZOS.correcao.tentativaMs);
    expect(chamadas.correcao?.tetoMs).toBe(PRAZOS.correcao.tetoMs);
    expect(PRAZOS.correcao.tentativaMs).toBeGreaterThan(PRAZOS.triagem.tentativaMs);
  });

  it("para de tentar quando o tempo total da função acaba", async () => {
    let relogio = 0;
    const vistos: string[] = [];
    await expect(
      completeRole(
        "triagem",
        [],
        async (modelo) => {
          vistos.push(modelo);
          relogio += 30_000;
          throw new Error("502 Stream ended before producing a non-ping SSE event");
        },
        opcoes({ agora: () => relogio }),
      ),
    ).rejects.toThrow("502");
    expect(relogio).toBeLessThanOrEqual(PRAZOS.triagem.totalMs + 30_000);
    expect(vistos.length).toBeLessThan(3);
  });

  it("a última tentativa não passa do que sobra do tempo total", async () => {
    let relogio = 0;
    const prazos: number[] = [];
    await completeRole(
      "triagem",
      [],
      async (_modelo, _mensagens, chamada) => {
        prazos.push(chamada!.prazoMs);
        if (prazos.length === 1) {
          relogio += PRAZOS.triagem.totalMs - 15_000;
          throw new Error("timed out");
        }
        return "ok";
      },
      opcoes({ agora: () => relogio }),
    );
    expect(prazos[1]).toBe(15_000);
  });

  it("logs identificam a falha sem copiar o texto retornado pelo provedor", async () => {
    const avisos: string[] = [];
    await expect(
      completeRole(
        "triagem",
        [],
        async () => {
          throw Object.assign(new Error("401 token-secreto-do-usuário"), { status: 401 });
        },
        opcoes({ aviso: (linha) => avisos.push(linha) }),
      ),
    ).rejects.toThrow();
    expect(avisos).toEqual([`[gateway] triagem ${RAPIDO_1}: HTTP 401`]);
    expect(avisos.join(" ")).not.toContain("token-secreto");
  });
});
