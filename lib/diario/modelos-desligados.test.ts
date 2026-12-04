import os from "node:os";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { detalheDeUso } from "@/lib/admin/log";
import { DiarioArquivo } from "./arquivo";

process.env.AUTH_SECRET ??= "chave-de-teste-dos-modelos";

describe("níveis de modelo no caderno", () => {
  it("desligar e ligar fica gravado, com auditoria, e o nível base não desliga", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-modelos-"));
    try {
      const arquivo = path.join(pasta, "study.json");
      const diario = await DiarioArquivo.abrir(arquivo);
      expect(diario.modelosDesligadosAtuais()).toEqual([]);
      expect(diario.definirModeloLigado("yoka-max", false, "dona")).toBe(true);
      expect(diario.definirModeloLigado("yoka-pro", false, "dona")).toBe(true);
      expect(diario.definirModeloLigado("yoka-leve", false, "dona")).toBe(false);
      expect(diario.definirModeloLigado("yoka-pro", true, "dona")).toBe(true);
      await diario.garantirGravado();
      const recarregado = await DiarioArquivo.abrir(arquivo);
      expect(recarregado.modelosDesligadosAtuais()).toEqual(["yoka-max"]);
      expect(recarregado.consultarAuditoria().filter((item) => item.acao === "modelo").map((item) => item.alvo))
        .toEqual(["yoka-pro:ligado", "yoka-pro:desligado", "yoka-max:desligado"]);
    } finally {
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("registro de uso por tentativa tem teto por pessoa e minuto, e lê só a janela pedida", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-uso-"));
    try {
      const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
      const agora = Date.parse("2026-12-04T12:00:00Z");
      const linha = detalheDeUso({ funcao: "escrita", modelo: "openai/gpt-oss-120b (free)", ms: 1_000, ok: true, nivel: "yoka-agil" });
      diario.registrarLog("modelo", linha, "ana", agora - 8 * 86_400_000);
      for (let i = 0; i < 100; i += 1) diario.registrarLog("modelo", linha, "ana", agora);
      diario.registrarLog("turno", "pergunta 1 de 3", "ana", agora);
      const janela = diario.registrosDoTipo("modelo", agora - 7 * 86_400_000);
      expect(janela.length).toBe(40);
      expect(janela.every((item) => item.tipo === "modelo" && item.detalhe === linha)).toBe(true);
      await diario.registrosGravados();
    } finally {
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });
});
