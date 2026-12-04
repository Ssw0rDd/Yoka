import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DiarioArquivo } from "./arquivo";
import { Diario, aplicarTituloDoModelo, falaNoAr, paraCliente, trocasValidas } from "./diario";
import type { Chat } from "./diario";
import { turnoVazio } from "@/lib/tutor/types";

describe("diário", () => {
  afterEach(() => vi.useRealTimers());
  it("usuário A não lê o chat de B", () => {
    const diario = new Diario([]);
    const chat = diario.criar("a");
    expect(diario.ler("b", chat.id)).toBeNull();
    expect(diario.listar("b")).toEqual([]);
    expect(diario.gravar("b", { ...chat, title: "invadido" })).toBe(false);
    expect(diario.apagar("b", chat.id)).toBe(false);
    expect(diario.ler("a", chat.id)?.title).toBe("Chat novo");
  });

  it("o modelo nomeia o chat novo e a pessoa trava o nome ao editar", () => {
    const diario = new Diario([]);
    const chat = diario.criar("a");
    aplicarTituloDoModelo(chat, "Gases nobres");
    expect(chat.title).toBe("Gases nobres");
    expect(chat.tituloManual).toBe(false);

    aplicarTituloDoModelo(chat, "Tabela periódica");
    expect(chat.title).toBe("Tabela periódica");

    chat.tituloManual = true;
    chat.title = "Meu resumo";
    aplicarTituloDoModelo(chat, "Outro nome");
    expect(chat.title).toBe("Meu resumo");

    const antigo = diario.criar("a");
    antigo.title = "me ensine química";
    aplicarTituloDoModelo(antigo, "Química");
    expect(antigo.title).toBe("me ensine química");
  });

  it("dono apaga o próprio chat", () => {
    const diario = new Diario([]);
    const chat = diario.criar("a");
    expect(diario.apagar("a", chat.id)).toBe(true);
    expect(diario.ler("a", chat.id)).toBeNull();
    expect(diario.listar("a")).toEqual([]);
  });

  it("a resposta de uma gravação mostra a mesma data recente que a lista de chats", () => {
    const diario = new Diario([]);
    const chat = diario.criar("a");
    chat.updatedAt = "2020-01-01T00:00:00.000Z";
    chat.messages.push({ id: "m1", role: "aluno", text: "Olá" });
    expect(diario.gravar("a", chat)).toBe(true);
    expect(Date.parse(paraCliente(chat).updatedAt)).toBeGreaterThan(Date.parse("2020-01-01T00:00:00.000Z"));
    expect(paraCliente(chat).updatedAt).toBe(diario.listar("a")[0].updatedAt);
  });

  it("o corte usa a fala salva, não o texto escrito da aula", () => {
    expect(falaNoAr([
      { id: "1", role: "tutor", text: "A queda foi em 1789, com detalhes de aula.", turn: turnoVazio({ mode: "explicar", speechText: "A Bastilha caiu em mil setecentos e oitenta e nove." }) },
      { id: "2", role: "aluno", text: "era a Bastilha" },
    ])).toBe("A Bastilha caiu em mil setecentos e oitenta e nove.");
    expect(falaNoAr([{ id: "3", role: "aluno", text: "oi" }])).toBe("");
  });

  it("acha o link pelo hash e ignora revogado", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-22T12:00:00.000Z"));
    const diario = new Diario([]);
    const aula = diario.criar("a");
    aula.provaLinks = [{
      provaId: "p1",
      hash: "hash-vivo",
      criadoEm: "2026-10-20T12:00:00.000Z",
      revogado: false,
      teto: 80,
      gabarito: [],
      tentativas: [],
    }, {
      provaId: "p2",
      hash: "hash-morto",
      criadoEm: "2026-10-20T12:00:00.000Z",
      revogado: true,
      teto: 80,
      gabarito: [],
      tentativas: [],
    }];
    expect(diario.acharLinkProva("hash-vivo")?.chat.id).toBe(aula.id);
    expect(diario.acharLinkProva("hash-morto")).toBeNull();
    expect(diario.acharLinkProva("")).toBeNull();
    vi.setSystemTime(new Date("2026-10-27T12:00:00.000Z"));
    expect(diario.acharLinkProva("hash-vivo")).toBeNull();
  });

  it("visão do cliente não leva o gabarito", () => {
    const diario = new Diario([]);
    const chat = diario.criar("a");
    chat.exam = {
      items: [{ id: "q1", kind: "multipla", stem: "x", choices: [], answer: "B", why: "segredo" }],
    };
    chat.provaLinks = [{
      provaId: "p1",
      hash: "segredo-hash",
      criadoEm: "2026-10-20T12:00:00.000Z",
      revogado: false,
      teto: 80,
      gabarito: [{ id: "q1", kind: "multipla", stem: "x", choices: [], answer: "B", why: "segredo" }],
      tentativas: [],
    }];
    const publico = paraCliente(chat);
    expect(JSON.stringify(publico)).not.toContain("segredo");
    expect(JSON.stringify(publico)).not.toContain("segredo-hash");
    expect(JSON.stringify(publico)).not.toContain('"answer"');
    expect("exam" in publico).toBe(false);
    expect("provaLinks" in publico).toBe(false);
    chat.desafio = {
      provaId: "d-1",
      items: [{ id: "d1", kind: "multipla", stem: "x", choices: [], answer: "B", why: "segredo" }],
    };
    chat.desafios = [{
      id: "d-1",
      createdAt: "2026-10-20T12:00:00.000Z",
      items: [{ id: "d1", kind: "multipla", stem: "x", choices: [] }],
      respostas: null,
      resultados: null,
      score: null,
    }];
    const desafioPublico = paraCliente(chat);
    expect("desafio" in desafioPublico).toBe(false);
    expect(desafioPublico.desafios).toHaveLength(1);
    expect(JSON.stringify(desafioPublico.desafios)).not.toContain("segredo");
    chat.desafioSalas = [{
      desafioId: "d-1",
      hash: "hash-sala",
      codigo: "CDEFGH",
      criadoEm: "2026-10-20T12:00:00.000Z",
      gabarito: [{ id: "d1", kind: "multipla", stem: "x", choices: [], answer: "B", why: "segredo" }],
      tentativas: [],
    }];
    const salaPublica = paraCliente(chat);
    expect(salaPublica.salasDesafio).toEqual([{ desafioId: "d-1", codigo: "CDEFGH" }]);
    expect(JSON.stringify(salaPublica)).not.toContain("hash-sala");
    expect(JSON.stringify(salaPublica.salasDesafio)).not.toContain("segredo");
  });

  it("troca que falhou não aparece para o cliente nem volta como fala", () => {
    const diario = new Diario([]);
    const chat = diario.criar("a");
    chat.messages = [
      { id: "1", role: "aluno", text: "o que é um gás nobre?" },
      {
        id: "2",
        role: "tutor",
        text: "Os modelos não responderam.",
        turn: { ...turnoVazio(), mode: "erro", error: "Os modelos não responderam." },
      },
      { id: "3", role: "aluno", text: "o que é um gás nobre?" },
      { id: "4", role: "tutor", text: "Um gás nobre quase não reage.", turn: turnoVazio({ mode: "explicar" }) },
    ];
    expect(paraCliente(chat).messages.map((mensagem) => mensagem.id)).toEqual(["3", "4"]);
    expect(trocasValidas(chat.messages).map((mensagem) => mensagem.text)).toEqual([
      "o que é um gás nobre?",
      "Um gás nobre quase não reage.",
    ]);
  });

  it("chat gravado antes da prova escrita abre com provas, cartões e desenhos vazios", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "antes-"));
    const arquivo = path.join(pasta, "study.json");
    const antigo = {
      id: "velho",
      userId: "a",
      title: "Química",
      createdAt: "2026-10-17T00:00:00.000Z",
      updatedAt: "2026-10-17T00:00:00.000Z",
      memory: { subject: "", level: "", goal: "", summary: "", strengths: [], gaps: [] },
      mindMap: [],
      messages: [],
      exam: null,
    };
    await writeFile(arquivo, JSON.stringify({ chats: [antigo] }), "utf8");
    const diario = await DiarioArquivo.abrir(arquivo);
    const chat = diario.ler("a", "velho");
    expect(chat).toMatchObject({ provas: [], cartoes: [], desenhos: {}, provaLinks: [] });
    expect(paraCliente(chat!)).toMatchObject({ provas: [], cartoes: [], desenhos: {} });
    expect("provaLinks" in paraCliente(chat!)).toBe(false);
  });

  it("arquivo ausente começa vazio", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "antes-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "nao-existe.json"));
    expect(diario.listar("a")).toEqual([]);
  });

  it("arquivo ilegível não vira caderno vazio", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "antes-"));
    const arquivo = path.join(pasta, "study.json");
    await writeFile(arquivo, "{quebrado", "utf8");
    await expect(DiarioArquivo.abrir(arquivo)).rejects.toThrow();
  });
});

export type { Chat };
