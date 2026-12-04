import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DiarioArquivo } from "@/lib/diario/arquivo";
import { aplicarLote, LIMITE_LOTE, lerLote, type PedidoLote } from "./lote";
import { textoDaNota } from "./nota";

process.env.AUTH_SECRET ??= "chave-de-teste-do-lote";

describe("validação do lote", () => {
  it("recusa ação desconhecida, lista vazia, ID ruim e mais de 100 pessoas", () => {
    expect(lerLote(null)).toBe("Pedido incompleto.");
    expect(lerLote({ acao: "apagar", ids: ["a"] })).toBe("Ação desconhecida.");
    expect(lerLote({ acao: "zerar", ids: [] })).toBe("Escolha ao menos uma pessoa.");
    expect(lerLote({ acao: "zerar", ids: ["a", 3] })).toBe("Lista de pessoas inválida.");
    expect(lerLote({ acao: "zerar", ids: ["x".repeat(81)] })).toBe("Lista de pessoas inválida.");
    const muitos = Array.from({ length: LIMITE_LOTE + 1 }, (_, i) => `p${i}`);
    expect(lerLote({ acao: "zerar", ids: muitos })).toMatch(/no máximo 100/);
  });

  it("valida os campos de cada ação e tira IDs repetidos", () => {
    expect(lerLote({ acao: "plano", ids: ["a"], plano: "livre", dias: 30 })).toMatch(/Estudo, Foco ou Tutor/);
    expect(lerLote({ acao: "plano", ids: ["a"], plano: "foco", dias: 0 })).toMatch(/1 a 365/);
    expect(lerLote({ acao: "plano", ids: ["a", "a"], plano: "foco", dias: "30" })).toEqual({ acao: "plano", ids: ["a"], plano: "foco", dias: 30 });
    expect(lerLote({ acao: "estender", ids: ["a"], dias: 400 })).toMatch(/365/);
    expect(lerLote({ acao: "pausar", ids: ["a"], horas: 0 })).toMatch(/1 hora/);
    expect(lerLote({ acao: "pausar", ids: ["a"], horas: "", motivo: "x" })).toEqual({ acao: "pausar", ids: ["a"], motivo: "x", horas: null });
    expect(lerLote({ acao: "recado", ids: ["a"], texto: "<b></b>oi" })).toMatch(/4 a 140/);
    expect(lerLote({ acao: "recado", ids: ["a"], texto: "Revise hoje", horas: 500 })).toMatch(/168/);
    expect(lerLote({ acao: "recado", ids: ["a"], texto: "Revise hoje", nivel: "urgente" })).toEqual({
      acao: "recado", ids: ["a"], texto: "Revise hoje", horas: 24, nivel: "urgente",
    });
  });
});

describe("lote no caderno", () => {
  it("aplica item a item, pula quem não muda e anota uma auditoria por pessoa alterada", async () => {
    const pasta = await mkdtemp(path.join(tmpdir(), "yoka-lote-"));
    try {
      const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
      const ana = await diario.criarContaConfirmada("Ana", "ana@example.test", "senha-segura-1");
      const beto = await diario.criarContaConfirmada("Beto", "beto@example.test", "senha-segura-2");
      if (!ana.ok || !beto.ok) throw new Error("contas");
      await diario.garantirPessoaConfirmada({ id: "dona", email: "dona@yoka.dev", nome: "Dona", origem: "google" });
      const agora = Date.parse("2026-12-04T15:00:00.000Z");
      const antes = diario.consultarAuditoria().length;

      const plano: PedidoLote = { acao: "plano", ids: [ana.id, beto.id, "fantasma"], plano: "foco", dias: 10 };
      const resultado = aplicarLote(diario, plano, "dona", agora);
      expect(resultado).toEqual([
        { id: ana.id, status: "ok" },
        { id: beto.id, status: "ok" },
        { id: "fantasma", status: "erro", mensagem: "Pessoa não encontrada." },
      ]);
      expect(diario.pessoaExistente(ana.id)?.planoAte).toBe("2026-12-14T15:00:00.000Z");
      expect(diario.consultarAuditoria().length - antes).toBe(2);

      // Pausa pula a própria conta do admin; retomar pula quem não está pausado.
      const pausa = aplicarLote(diario, { acao: "pausar", ids: [ana.id, "dona"], motivo: "revisão", horas: null }, "dona", agora);
      expect(pausa[1]).toEqual({ id: "dona", status: "pulada", mensagem: "Você não pode pausar a própria conta." });
      expect(pausa[0]).toEqual({ id: ana.id, status: "ok" });
      const retomar = aplicarLote(diario, { acao: "retomar", ids: [ana.id, beto.id] }, "dona", agora);
      expect(retomar).toEqual([
        { id: ana.id, status: "ok" },
        { id: beto.id, status: "pulada", mensagem: "A conta não estava pausada." },
      ]);
      const acoes = diario.consultarAuditoria().slice(0, 2).map((item) => [item.acao, item.alvo]);
      expect(acoes).toEqual([["desbloquear", ana.id], ["bloquear", ana.id]]);
      await diario.garantirGravado();
    } finally {
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });
});

describe("nota interna", () => {
  it("guarda texto puro, tira controles e recusa mais de 1000 caracteres", () => {
    expect(textoDaNota("  Pediu reembolso\r\n\n\n\nRetornar sexta\u0007  ")).toBe("Pediu reembolso\n\nRetornar sexta");
    expect(textoDaNota("")).toBe("");
    expect(textoDaNota(42)).toBeNull();
    expect(textoDaNota("a".repeat(1000))).toHaveLength(1000);
    expect(textoDaNota("a".repeat(1001))).toBeNull();
  });
});
