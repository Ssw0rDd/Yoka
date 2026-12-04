import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ diario: null as unknown }));
vi.mock("@/lib/diario/arquivo", async (original) => {
  const real = await original<typeof import("@/lib/diario/arquivo")>();
  return { ...real, diarioAtual: async () => mocks.diario };
});

import { DiarioArquivo } from "@/lib/diario/arquivo";
import { definirTransporte } from "./envio";
import { processarLembrete } from "./processar";

describe("entrega semanal da rotina", () => {
  let pasta: string;
  let arquivo: string;
  let diario: DiarioArquivo;

  beforeEach(async () => {
    vi.stubEnv("DATA_KEY", randomBytes(32).toString("base64"));
    vi.stubEnv("SMTP_HOST", "smtp.exemplo.local");
    vi.stubEnv("SMTP_FROM", "rotina@yoka.local");
    pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-rotina-"));
    arquivo = path.join(pasta, "diario.json");
    diario = await DiarioArquivo.abrir(arquivo);
    diario.garantirPessoa({ id: "ana", email: "ana@escola.test", nome: "Ana" });
    diario.definirPlano("ana", "tutor", new Date(Date.now() + 30 * 24 * 60 * 60_000).toISOString(), "admin");
    await diario.gravarPerfilConfirmado("ana", { ...diario.lerPerfil("ana"), rotinaTexto: "revisar células", rotinaEmail: true });
    mocks.diario = diario;
  });

  afterEach(async () => {
    definirTransporte(null);
    mocks.diario = null;
    vi.unstubAllEnvs();
    await rm(pasta, { recursive: true, force: true });
  });

  it("reserva no disco antes do SMTP e não duplica na visita ou passagem seguinte", async () => {
    const cartas: string[] = [];
    definirTransporte(async (carta) => {
      const salvo = await DiarioArquivo.abrir(arquivo);
      expect(salvo.lerPerfil("ana").rotinaEmailTentativaEm).not.toBeNull();
      cartas.push(carta.para);
      return true;
    });
    const resultados = await Promise.all([processarLembrete("ana"), processarLembrete("ana")]);
    expect(resultados).toContain("enviado");
    expect(resultados).toContain("ignorado");
    expect(cartas).toEqual(["ana@escola.test"]);
    mocks.diario = await DiarioArquivo.abrir(arquivo);
    expect((mocks.diario as DiarioArquivo).lerPerfil("ana").rotinaEmailEm).not.toBeNull();
    expect(await processarLembrete("ana")).toBe("ignorado");
    expect(cartas).toHaveLength(1);
  });

  it("não envia se a reserva não foi gravada", async () => {
    const enviar = vi.fn(async () => true);
    definirTransporte(enviar);
    vi.spyOn(diario, "gravarPerfilConfirmado").mockRejectedValueOnce(new Error("disco"));
    await expect(processarLembrete("ana")).rejects.toThrow("disco");
    expect(enviar).not.toHaveBeenCalled();
  });

  it("não repete automaticamente uma entrega SMTP incerta", async () => {
    const enviar = vi.fn(async () => false);
    definirTransporte(enviar);
    expect(await processarLembrete("ana")).toBe("falhou");
    expect((await DiarioArquivo.abrir(arquivo)).lerPerfil("ana").rotinaEmailTentativaEm).not.toBeNull();
    expect(await processarLembrete("ana")).toBe("ignorado");
    expect(enviar).toHaveBeenCalledTimes(1);
  });

  it("ignora Foco, pausa, manutenção e opt-out antes de reservar", async () => {
    vi.stubEnv("ADMIN_USER_IDS", "");
    const enviar = vi.fn(async () => true);
    definirTransporte(enviar);
    expect(diario.idsComRotinaEmail()).toEqual(["ana"]);
    const ate = new Date(Date.now() + 30 * 24 * 60 * 60_000).toISOString();
    diario.definirPlano("ana", "foco", ate, "admin");
    expect(await processarLembrete("ana")).toBe("ignorado");
    diario.definirPlano("ana", "tutor", ate, "admin");
    diario.bloquear("ana", true, "admin");
    expect(await processarLembrete("ana")).toBe("ignorado");
    diario.bloquear("ana", false, "admin");
    diario.definirManutencao({ ligada: true }, "admin");
    expect(await processarLembrete("ana")).toBe("ignorado");
    diario.definirManutencao({ ligada: false }, "admin");
    await diario.gravarPerfilConfirmado("ana", { ...diario.lerPerfil("ana"), rotinaEmail: false });
    expect(diario.idsComRotinaEmail()).toEqual([]);
    expect(await processarLembrete("ana")).toBe("ignorado");
    expect(enviar).not.toHaveBeenCalled();
    expect(diario.lerPerfil("ana").rotinaEmailTentativaEm).toBeNull();
  });
});
