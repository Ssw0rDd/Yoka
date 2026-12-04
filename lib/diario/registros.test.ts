import os from "node:os";
import path from "node:path";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { registroDe, type Registro } from "@/lib/admin/log";
import { DiarioArquivo, LIMITE_AUDITORIA } from "./arquivo";
import { caminhoDosRegistros, DiarioRegistros, LIMITE_REGISTROS, PRAZO_REGISTROS_MS, reterRegistros } from "./registros";

process.env.AUTH_SECRET ??= "chave-de-teste-dos-registros";

const DIA = 86_400_000;
let pasta = "";

beforeEach(async () => {
  pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-registros-"));
});

afterEach(async () => {
  await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

function linhas(texto: string) {
  return texto.split("\n").filter(Boolean).length;
}

describe("retenção dos registros", () => {
  it("os tetos padrão são 20 mil eventos, 90 dias e 5 mil ações de auditoria", () => {
    expect(LIMITE_REGISTROS).toBe(20_000);
    expect(PRAZO_REGISTROS_MS).toBe(90 * DIA);
    expect(LIMITE_AUDITORIA).toBe(5_000);
  });

  it("corta pelo prazo e depois pelo teto, mantendo a ordem", () => {
    const agora = Date.parse("2026-12-04T12:00:00.000Z");
    const itens = [100, 91, 89, 10, 1].map((dias, i) => ({ ...registroDe("turno", `r${i}`, agora - dias * DIA), id: `r${i}` }));
    expect(reterRegistros(itens, agora).map((item) => item.id)).toEqual(["r2", "r3", "r4"]);
    expect(reterRegistros(itens, agora, 2).map((item) => item.id)).toEqual(["r3", "r4"]);
  });

  it("no teto, o mais velho sai e o índice por pessoa acompanha", async () => {
    const arquivo = path.join(pasta, "r.registros");
    const registros = new DiarioRegistros(arquivo, [], 0, { limite: 5 });
    for (let i = 0; i < 8; i += 1) registros.adicionar(registroDe("turno", `n${i}`, Date.now(), i % 2 ? "par" : "impar"));
    expect(registros.total).toBe(5);
    expect(registros.recentes().map((item) => item.detalhe)).toEqual(["n7", "n6", "n5", "n4", "n3"]);
    expect(registros.doUsuario("par").map((item) => item.detalhe)).toEqual(["n3", "n5", "n7"]);
    expect(registros.doUsuario("impar").map((item) => item.detalhe)).toEqual(["n4", "n6"]);
    await registros.gravado();
    const reaberto = await DiarioRegistros.abrir(arquivo, [], { limite: 5 });
    expect(reaberto.recentes().map((item) => item.detalhe)).toEqual(["n7", "n6", "n5", "n4", "n3"]);
  });

  it("descarta pelo prazo também ao adicionar", () => {
    let agora = Date.parse("2026-12-04T12:00:00.000Z");
    const registros = new DiarioRegistros(path.join(pasta, "p.registros"), [], 0, { prazoMs: DIA, agora: () => agora });
    registros.adicionar(registroDe("login", "velho", agora, "ana"));
    agora += 2 * DIA;
    registros.adicionar(registroDe("login", "novo", agora, "ana"));
    expect(registros.recentes().map((item) => item.detalhe)).toEqual(["novo"]);
    expect(registros.doUsuario("ana")).toHaveLength(1);
  });
});

describe("arquivo de registros", () => {
  it("acrescenta um lote por vez sem reescrever, cifrado, e reescreve enxuto quando sobra lixo", async () => {
    const arquivo = path.join(pasta, "a.registros");
    const registros = new DiarioRegistros(arquivo, [], 0, { limite: 4_000 });
    for (let i = 0; i < 10; i += 1) registros.adicionar(registroDe("turno", `pergunta ${i}`, Date.now(), "ana"));
    await registros.gravado();
    // Os dez do mesmo instante viram uma linha só.
    const primeiro = await readFile(arquivo, "utf8");
    expect(linhas(primeiro)).toBe(1);
    expect(primeiro).not.toContain("pergunta");
    registros.adicionar(registroDe("turno", "mais uma", Date.now(), "ana"));
    await registros.gravado();
    expect(linhas(await readFile(arquivo, "utf8"))).toBe(2);

    // Passando do teto, os velhos saem da memória; o arquivo é reescrito quando a sobra passa da folga.
    for (let lote = 0; lote < 6; lote += 1) {
      for (let i = 0; i < 1_000; i += 1) registros.adicionar(registroDe("turno", `l${lote}-${i}`, Date.now(), "beto"));
      await registros.gravado();
    }
    expect(registros.total).toBe(4_000);
    const reaberto = await DiarioRegistros.abrir(arquivo, [], { limite: 4_000 });
    expect(reaberto.total).toBe(4_000);
    expect(reaberto.recentes(1)[0]!.detalhe).toBe("l5-999");
    // O arquivo nunca guarda mais que teto + folga (1 000 aqui).
    const texto = await readFile(arquivo, "utf8");
    expect(linhas(texto)).toBeLessThanOrEqual(7);
  });

  it("ignora uma linha cortada por queda no meio da escrita", async () => {
    const arquivo = path.join(pasta, "c.registros");
    const registros = new DiarioRegistros(arquivo);
    registros.adicionar(registroDe("login", "ok", Date.now(), "ana"));
    await registros.gravado();
    await writeFile(arquivo, `${await readFile(arquivo, "utf8")}WU9LQTE=lixo-cortado`);
    const reaberto = await DiarioRegistros.abrir(arquivo);
    expect(reaberto.recentes().map((item) => item.detalhe)).toEqual(["ok"]);
  });

  it("descartarDepois apaga o que entrou depois da marca, até do disco", async () => {
    const arquivo = path.join(pasta, "d.registros");
    const registros = new DiarioRegistros(arquivo);
    registros.adicionar(registroDe("manutencao", "antes"));
    const marca = registros.ultimo();
    registros.adicionar(registroDe("manutencao", "ligada"));
    await registros.gravado();
    registros.descartarDepois(marca);
    await registros.gravado();
    expect(registros.recentes().map((item) => item.detalhe)).toEqual(["antes"]);
    expect((await DiarioRegistros.abrir(arquivo)).recentes().map((item) => item.detalhe)).toEqual(["antes"]);
  });
});

describe("registros no caderno", () => {
  it("migra os registros legados do caderno para o arquivo próprio", async () => {
    const caderno = path.join(pasta, "study.json");
    const legado: Registro = { id: "legado-1", em: new Date().toISOString(), tipo: "gateway", detalhe: "HTTP 503" };
    await writeFile(caderno, JSON.stringify({ chats: [], registros: [legado] }));
    const diario = await DiarioArquivo.abrir(caderno);
    expect(diario.listarRegistros()[0]).toMatchObject({ id: "legado-1" });
    diario.registrarLog("login", "entrou", "ana");
    await diario.garantirGravado();
    const reaberto = await DiarioArquivo.abrir(caderno);
    expect(reaberto.consultarRegistros().map((item) => item.id)).toContain("legado-1");
    expect(await readFile(caminhoDosRegistros(caderno), "utf8")).not.toContain("HTTP 503");
  });

  it("uma escrita de registro não reescreve o caderno, e excluir a conta apaga os registros da pessoa", async () => {
    const caderno = path.join(pasta, "study.json");
    const diario = await DiarioArquivo.abrir(caderno);
    diario.garantirPessoa({ id: "ana", email: "ana@example.test", nome: "Ana", origem: "google" });
    diario.garantirPessoa({ id: "beto", email: "beto@example.test", nome: "Beto", origem: "google" });
    await diario.garantirGravado();
    const antes = await readFile(caderno);
    diario.registrarLog("voz", "leitura: 10 caracteres", "ana");
    diario.registrarLog("voz", "leitura: 12 caracteres", "beto");
    await diario.registrosGravados();
    expect((await readFile(caderno)).equals(antes)).toBe(true);
    expect(linhas(await readFile(caminhoDosRegistros(caderno), "utf8"))).toBe(1);
    expect(diario.linhaDoTempo("ana").map((item) => item.detalhe)).toEqual(["leitura: 10 caracteres"]);

    await diario.excluirUsuario("ana");
    expect(diario.linhaDoTempo("ana")).toEqual([]);
    const reaberto = await DiarioArquivo.abrir(caderno);
    expect(reaberto.consultarRegistros().some((item) => item.userId === "ana")).toBe(false);
    expect(reaberto.linhaDoTempo("beto")).toHaveLength(1);
  });

  it("freia login recusado em massa sem e-mail no registro", async () => {
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    for (let i = 0; i < 24; i += 1) await diario.autenticar(`ninguem${i}@example.test`, "qualquer-senha");
    const recusas = diario.consultarRegistros().filter((item) => item.tipo === "login-recusado");
    expect(recusas.length).toBeLessThanOrEqual(20);
    expect(recusas.every((item) => !item.detalhe.includes("@") && !item.userId)).toBe(true);
  });

  it("a auditoria guarda até 5 mil ações", async () => {
    const caderno = path.join(pasta, "study.json");
    const diario = await DiarioArquivo.abrir(caderno);
    diario.garantirPessoa({ id: "ana", origem: "google" });
    for (let i = 0; i < LIMITE_AUDITORIA + 50; i += 1) diario.zerarCota("ana", "dona");
    await diario.garantirGravado();
    const reaberto = await DiarioArquivo.abrir(caderno);
    expect(reaberto.consultarAuditoria()).toHaveLength(LIMITE_AUDITORIA);
    expect(reaberto.linhaDoTempo("ana").filter((item) => item.origem === "auditoria")).toHaveLength(LIMITE_AUDITORIA);
  });
});
