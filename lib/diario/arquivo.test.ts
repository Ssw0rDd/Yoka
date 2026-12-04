import os from "node:os";
import path from "node:path";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";

const escritas = vi.hoisted(() => ({
  total: 0,
  falhar: 0,
  bloquear: null as null | { iniciar: () => void; espera: Promise<void> },
}));

vi.mock("node:fs/promises", async (original) => {
  const real = await original<typeof import("node:fs/promises")>();
  return {
    ...real,
    writeFile: (...args: Parameters<typeof real.writeFile>) => {
      escritas.total += 1;
      const bloqueio = escritas.bloquear;
      if (bloqueio) {
        escritas.bloquear = null;
        bloqueio.iniciar();
        return bloqueio.espera.then(() => real.writeFile(...args));
      }
      if (escritas.falhar > 0) {
        escritas.falhar -= 1;
        return Promise.reject(new Error("disco"));
      }
      return real.writeFile(...args);
    },
  };
});

import { DiarioArquivo } from "./arquivo";

// O caderno recusa gravação sem chave; o teste usa uma chave isolada.
process.env.AUTH_SECRET ??= "chave-de-teste-do-diario-em-arquivo";

describe("diário em arquivo", () => {
  it("falha no disco preserva senha, sessão e token para repetir a recuperação", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-reset-disco-"));
    try {
      const arquivo = path.join(pasta, "study.json");
      const diario = await DiarioArquivo.abrir(arquivo);
      const conta = await diario.criarContaConfirmada("Ana", "ana@exemplo.com", "senha-antiga");
      if (!conta.ok) throw new Error("conta");
      const token = diario.pedirReset("ana@exemplo.com")!;
      await diario.garantirGravado();
      const epoca = diario.epocaSessao(conta.id);
      escritas.falhar = 1;
      await expect(diario.consumirReset(token, "senha-nova-ok")).rejects.toThrow("disco");
      expect(diario.sessaoValida(conta.id, epoca)).toBe(true);
      expect((await diario.autenticar("ana@exemplo.com", "senha-antiga"))?.id).toBe(conta.id);
      const reaberto = await DiarioArquivo.abrir(arquivo);
      expect((await reaberto.autenticar("ana@exemplo.com", "senha-antiga"))?.id).toBe(conta.id);
      expect(await diario.consumirReset(token, "senha-nova-ok")).toBe(true);
      expect(diario.sessaoValida(conta.id, epoca)).toBe(false);
    } finally {
      escritas.falhar = 0;
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });
  it("persiste registros operacionais sem conteúdo sensível", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-log-"));
    const arquivo = path.join(pasta, "study.json");
    const diario = await DiarioArquivo.abrir(arquivo);
    diario.registrarLog("gateway", "HTTP 503 password=segredo");
    await diario.garantirGravado();
    const recarregado = await DiarioArquivo.abrir(arquivo);
    expect(recarregado.listarRegistros()[0]).toMatchObject({ tipo: "gateway", detalhe: "HTTP 503 [omitido]" });
    await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  });

  it("uma rajada de gravações vira uma escrita só, com o estado mais novo", async () => {
    escritas.total = 0;
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-"));
    const arquivo = path.join(pasta, "study.json");
    const diario = await DiarioArquivo.abrir(arquivo);
    const chat = diario.criar("u1");
    for (let i = 1; i <= 20; i++) diario.gravar("u1", { ...chat, title: `Título ${i}` });
    await diario.gravado();

    const cru = await readFile(arquivo);
    expect(cru.subarray(0, 5).toString("utf8")).toBe("YOKA1");
    expect(cru.toString("utf8")).not.toContain("Título 20");
    const deNovo = await DiarioArquivo.abrir(arquivo);
    expect(deNovo.ler("u1", chat.id)?.title).toBe("Título 20");
    expect(escritas.total).toBe(1);
  });

  it("gravação que chega durante uma escrita ainda vai para o arquivo", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-"));
    const arquivo = path.join(pasta, "study.json");
    const diario = await DiarioArquivo.abrir(arquivo);
    const chat = diario.criar("u1");
    await Promise.resolve();
    diario.gravar("u1", { ...chat, title: "Depois" });
    await diario.gravado();

    const deNovo = await DiarioArquivo.abrir(arquivo);
    expect(deNovo.ler("u1", chat.id)?.title).toBe("Depois");
  });

  it("arquivo em claro é lido e a gravação seguinte sai cifrada", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-"));
    const arquivo = path.join(pasta, "study.json");
    const { writeFile } = await import("node:fs/promises");
    await writeFile(
      arquivo,
      JSON.stringify({
        chats: [
          {
            id: "c1",
            userId: "u1",
            title: "Química",
            createdAt: "2026-10-17T00:00:00.000Z",
            updatedAt: "2026-10-17T00:00:00.000Z",
            memory: { subject: "", level: "", goal: "", summary: "", strengths: [], gaps: [] },
            mindMap: [],
            messages: [],
            exam: null,
          },
        ],
      }),
      "utf8",
    );
    const diario = await DiarioArquivo.abrir(arquivo);
    expect(diario.ler("u1", "c1")?.title).toBe("Química");
    diario.gravarPerfil("u1", {
      nome: "Ana",
      tom: "serio",
      tema: "claro",
      jeito: "curto",
      temFoto: false,
      letra: "m",
      exemplos: true,
      figuras: true,
      vozAuto: false,
      interromperAoFalar: false,
    });
    await diario.gravado();
    const cru = await readFile(arquivo);
    expect(cru.toString("utf8")).not.toContain("Química");
    const deNovo = await DiarioArquivo.abrir(arquivo);
    expect(deNovo.ler("u1", "c1")?.title).toBe("Química");
    expect(deNovo.lerPerfil("u1")).toMatchObject({ nome: "Ana", tom: "serio", tema: "claro" });
  });

  it("exclusão de chat só se confirma no disco e volta atrás se a gravação falha", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-excluir-"));
    try {
      const arquivo = path.join(pasta, "study.json");
      const diario = await DiarioArquivo.abrir(arquivo);
      const chat = diario.criar("u1");
      await diario.gravado();
      escritas.falhar = 2;
      await expect(diario.apagarConfirmado("u1", chat.id)).rejects.toThrow("disco");
      expect(diario.ler("u1", chat.id)).not.toBeNull();
      expect((await DiarioArquivo.abrir(arquivo)).ler("u1", chat.id)).not.toBeNull();

      await diario.apagarConfirmado("u1", chat.id);
      expect((await DiarioArquivo.abrir(arquivo)).ler("u1", chat.id)).toBeNull();
    } finally {
      escritas.falhar = 0;
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("edição de chat só se confirma no disco e é revertida se a gravação falha", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-editar-"));
    try {
      const arquivo = path.join(pasta, "study.json");
      const diario = await DiarioArquivo.abrir(arquivo);
      const chat = diario.criar("u1");
      await diario.gravado();
      chat.title = "Biologia";
      escritas.falhar = 2;
      await expect(diario.confirmarEdicao("u1", chat, (atual) => { atual.title = "Chat novo"; })).rejects.toThrow("disco");
      expect(diario.ler("u1", chat.id)?.title).toBe("Chat novo");
      expect((await DiarioArquivo.abrir(arquivo)).ler("u1", chat.id)?.title).toBe("Chat novo");

      chat.title = "Biologia";
      await diario.confirmarEdicao("u1", chat, (atual) => { atual.title = "Chat novo"; });
      expect((await DiarioArquivo.abrir(arquivo)).ler("u1", chat.id)?.title).toBe("Biologia");
    } finally {
      escritas.falhar = 0;
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("preferências voltam ao valor anterior quando o disco falha", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-perfil-"));
    try {
      const arquivo = path.join(pasta, "study.json");
      const diario = await DiarioArquivo.abrir(arquivo);
      const anterior = diario.lerPerfil("u1");
      escritas.falhar = 2;
      await expect(diario.gravarPerfilConfirmado("u1", { ...anterior, tema: "claro" })).rejects.toThrow("disco");
      expect(diario.lerPerfil("u1")).toEqual(anterior);
      expect((await DiarioArquivo.abrir(arquivo)).lerPerfil("u1")).toEqual(anterior);

      await diario.gravarPerfilConfirmado("u1", { ...anterior, tema: "claro" });
      expect((await DiarioArquivo.abrir(arquivo)).lerPerfil("u1").tema).toBe("claro");
    } finally {
      escritas.falhar = 0;
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("cadastro só fica disponível depois de gravado e desaparece se o disco falha", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-cadastro-"));
    try {
      const arquivo = path.join(pasta, "study.json");
      const diario = await DiarioArquivo.abrir(arquivo);
      escritas.falhar = 2;
      const pendente = diario.criarContaConfirmada("Ana", "ana@exemplo.com", "senha-segura");
      const rejeicao = expect(pendente).rejects.toThrow("disco");
      expect(await diario.autenticar("ana@exemplo.com", "senha-segura")).toBeNull();
      await rejeicao;
      expect(await diario.autenticar("ana@exemplo.com", "senha-segura")).toBeNull();
      expect(await (await DiarioArquivo.abrir(arquivo)).autenticar("ana@exemplo.com", "senha-segura")).toBeNull();

      const criada = await diario.criarContaConfirmada("Ana", "ana@exemplo.com", "senha-segura");
      expect(criada.ok).toBe(true);
      expect((await (await DiarioArquivo.abrir(arquivo)).autenticar("ana@exemplo.com", "senha-segura"))?.id)
        .toBe(criada.ok ? criada.id : "");
    } finally {
      escritas.falhar = 0;
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("não publica conta ou pessoa enquanto o cadastro está pendente", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-cadastro-pendente-"));
    try {
      const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
      const pendente = diario.criarContaConfirmada("Ana", "ana@exemplo.com", "senha-segura");
      expect(diario.listarPessoas()).toEqual([]);
      expect(await diario.autenticar("ana@exemplo.com", "senha-segura")).toBeNull();
      const criada = await pendente;
      if (!criada.ok) throw new Error("Conta de teste não criada");
      expect(diario.pessoaExistente(criada.id)?.email).toBe("ana@exemplo.com");
    } finally {
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("não publica conta se a manutenção começa durante o hash da senha", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-cadastro-manutencao-"));
    try {
      const arquivo = path.join(pasta, "study.json");
      const diario = await DiarioArquivo.abrir(arquivo);
      const pendente = diario.criarContaConfirmada("Ana", "ana@exemplo.com", "senha-segura");
      diario.definirManutencao({ ligada: true, texto: "Em manutenção", ate: null }, "admin");

      expect(await pendente).toEqual({ ok: false, motivo: "manutencao" });
      expect(diario.listarPessoas()).toEqual([]);
      expect(await (await DiarioArquivo.abrir(arquivo)).autenticar("ana@exemplo.com", "senha-segura")).toBeNull();
    } finally {
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("reserva o e-mail normalizado durante cadastros simultâneos", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-cadastro-duplo-"));
    try {
      const arquivo = path.join(pasta, "study.json");
      const diario = await DiarioArquivo.abrir(arquivo);
      const primeiro = diario.criarContaConfirmada("Ana", " Ana@Exemplo.com ", "senha-segura");
      const segundo = diario.criarContaConfirmada("Outra", "ana@exemplo.com", "senha-segura");
      const terceiro = diario.criarContaConfirmada("Bia", "bia@exemplo.com", "senha-segura");
      const resultados = await Promise.all([primeiro, segundo, terceiro]);
      expect(resultados.filter((resultado) => resultado.ok)).toHaveLength(2);
      expect(resultados.filter((resultado) => !resultado.ok)).toEqual([{ ok: false, motivo: "existe" }]);
      expect(diario.listarPessoas()).toHaveLength(2);
      expect((await DiarioArquivo.abrir(arquivo)).listarPessoas()).toHaveLength(2);
    } finally {
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("chat novo não fica na memória nem reaparece após falha de gravação", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-chat-novo-"));
    try {
      const arquivo = path.join(pasta, "study.json");
      const diario = await DiarioArquivo.abrir(arquivo);
      escritas.falhar = 2;
      await expect(diario.criarConfirmado("u1")).rejects.toThrow("disco");
      expect(diario.listar("u1")).toEqual([]);
      expect((await DiarioArquivo.abrir(arquivo)).listar("u1")).toEqual([]);

      const chat = await diario.criarConfirmado("u1");
      expect(diario.ler("u1", chat.id)).not.toBeNull();
      expect((await DiarioArquivo.abrir(arquivo)).ler("u1", chat.id)).not.toBeNull();
    } finally {
      escritas.falhar = 0;
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("checkout novo não fica disponível quando a gravação falha", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-checkout-"));
    try {
      const arquivo = path.join(pasta, "study.json");
      const diario = await DiarioArquivo.abrir(arquivo);
      const checkout = {
        id: "chk_1", url: "https://zpaysolution.com/checkout/chk_1?token=abc", chave: "ana:estudo:1", userId: "ana", plano: "estudo" as const,
        valorCentavos: 1900, criadoEm: "2026-10-18T12:00:00.000Z",
      };
      escritas.falhar = 2;
      await expect(diario.guardarCheckoutConfirmado(checkout)).rejects.toThrow("disco");
      expect(diario.checkoutDe(checkout.id)).toBeNull();
      expect((await DiarioArquivo.abrir(arquivo)).checkoutDe(checkout.id)).toBeNull();

      await diario.guardarCheckoutConfirmado(checkout);
      expect((await DiarioArquivo.abrir(arquivo)).checkoutDe(checkout.id)?.valorCentavos).toBe(1900);
      expect((await DiarioArquivo.abrir(arquivo)).checkoutDe(checkout.id)?.url).toBe(checkout.url);
    } finally {
      escritas.falhar = 0;
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("checkout terminal libera nova compra, persiste e aceita pagamento tardio", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-checkout-terminal-"));
    try {
      const arquivo = path.join(pasta, "study.json");
      const diario = await DiarioArquivo.abrir(arquivo);
      diario.garantirPessoa({ id: "ana", email: "ana@exemplo.com", nome: "Ana" });
      const agora = Date.parse("2026-10-23T12:00:00.000Z");
      const checkout = {
        id: "chk_antigo", chave: "ana:estudo:1", userId: "ana", plano: "estudo" as const,
        valorCentavos: 1900, criadoEm: new Date(agora).toISOString(),
      };
      await diario.guardarCheckoutConfirmado(checkout);
      expect(diario.checkoutAberto("ana", "estudo", agora)?.id).toBe("chk_antigo");
      expect(await diario.marcarCheckoutEncerradoConfirmado("chk_antigo", "bia", "expired")).toBe("ausente");
      expect(diario.checkoutAberto("ana", "estudo", agora)?.id).toBe("chk_antigo");
      expect(await diario.marcarCheckoutEncerradoConfirmado("chk_antigo", "ana", "expired")).toBe("marcado");
      expect(diario.checkoutAberto("ana", "estudo", agora)).toBeNull();
      expect(diario.checkoutDe("chk_antigo")?.situacao).toBe("expired");
      expect(diario.checkoutDe("chk_antigo")?.encerradoEm).toBeDefined();
      expect(diario.jaPediu("ana", "estudo")).toBe(true);

      const reaberto = await DiarioArquivo.abrir(arquivo);
      expect(reaberto.checkoutDe("chk_antigo")?.situacao).toBe("expired");
      expect(reaberto.checkoutDe("chk_antigo")?.encerradoEm).toBe(diario.checkoutDe("chk_antigo")?.encerradoEm);
      expect(reaberto.checkoutAberto("ana", "estudo", agora)).toBeNull();
      const escritasAntes = escritas.total;
      expect(await reaberto.marcarCheckoutEncerradoConfirmado("chk_antigo", "ana", "expired")).toBe("repetido");
      expect(escritas.total).toBe(escritasAntes);
      expect(reaberto.promover(["chk_antigo"], "payment.paid:tardio", 1900, agora)).toBe("promovido");
      expect(reaberto.planoDe("ana", agora).id).toBe("estudo");
      await reaberto.garantirGravado();
    } finally {
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("mantém mais de cem checkouts encerrados para conciliar um pagamento tardio", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-checkout-retencao-"));
    try {
      const arquivo = path.join(pasta, "study.json");
      const diario = await DiarioArquivo.abrir(arquivo);
      diario.garantirPessoa({ id: "ana", nome: "Ana" });
      const agora = new Date().toISOString();
      for (let numero = 1; numero <= 130; numero++) {
        diario.guardarCheckout({
          id: `chk_${numero}`, chave: `ana:estudo:${numero}`, userId: "ana", plano: "estudo",
          valorCentavos: 1900, criadoEm: agora, situacao: "expired", encerradoEm: agora,
        });
      }
      await diario.garantirGravado();
      const reaberto = await DiarioArquivo.abrir(arquivo);
      expect(reaberto.checkoutDe("chk_1")?.situacao).toBe("expired");
      expect(reaberto.promover(["chk_1"], "payment.paid:tardio-1", 1900)).toBe("promovido");
      expect(reaberto.planoDe("ana").id).toBe("estudo");
      await reaberto.garantirGravado();
    } finally {
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("limita pendentes e terminais separadamente e remove terminais após trinta dias", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-checkout-limites-"));
    try {
      const arquivo = path.join(pasta, "study.json");
      const diario = await DiarioArquivo.abrir(arquivo);
      const agora = new Date().toISOString();
      const antigo = new Date(Date.now() - 31 * 24 * 60 * 60_000).toISOString();
      diario.guardarCheckout({ id: "terminal_antigo", chave: "t:antigo", userId: "ana", plano: "estudo", valorCentavos: 1900, criadoEm: antigo, situacao: "failed", encerradoEm: antigo });
      for (let numero = 1; numero <= 1_001; numero++) {
        diario.guardarCheckout({ id: `p_${numero}`, chave: `p:${numero}`, userId: "ana", plano: "estudo", valorCentavos: 1900, criadoEm: agora });
        diario.guardarCheckout({ id: `t_${numero}`, chave: `t:${numero}`, userId: "ana", plano: "estudo", valorCentavos: 1900, criadoEm: agora, situacao: "expired", encerradoEm: agora });
      }
      await diario.garantirGravado();
      const reaberto = await DiarioArquivo.abrir(arquivo);
      expect(reaberto.checkoutDe("terminal_antigo")).toBeNull();
      expect(reaberto.checkoutDe("p_1")).toBeNull();
      expect(reaberto.checkoutDe("t_1")).toBeNull();
      expect(reaberto.checkoutDe("p_2")).not.toBeNull();
      expect(reaberto.checkoutDe("t_2")).not.toBeNull();
      expect(reaberto.checkoutDe("p_1001")).not.toBeNull();
      expect(reaberto.checkoutDe("t_1001")).not.toBeNull();
    } finally {
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("prioriza o terminal recém-confirmado quando o limite já está cheio", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-checkout-prioridade-"));
    try {
      const arquivo = path.join(pasta, "study.json");
      const diario = await DiarioArquivo.abrir(arquivo);
      const agora = new Date().toISOString();
      diario.guardarCheckout({ id: "pendente_antigo", chave: "p:antigo", userId: "ana", plano: "estudo", valorCentavos: 1900, criadoEm: agora });
      for (let numero = 1; numero <= 1_000; numero++) {
        diario.guardarCheckout({ id: `t_${numero}`, chave: `t:${numero}`, userId: "ana", plano: "estudo", valorCentavos: 1900, criadoEm: agora, situacao: "expired", encerradoEm: agora });
      }
      await diario.garantirGravado();
      expect(await diario.marcarCheckoutEncerradoConfirmado("pendente_antigo", "ana", "failed")).toBe("marcado");
      expect(diario.checkoutDe("pendente_antigo")?.situacao).toBe("failed");
      const reaberto = await DiarioArquivo.abrir(arquivo);
      expect(reaberto.checkoutDe("pendente_antigo")?.situacao).toBe("failed");
      expect(reaberto.checkoutDe("t_1")).toBeNull();
      expect(reaberto.checkoutDe("t_1000")).not.toBeNull();
    } finally {
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("preserva terminal legado sem data e ignora data de encerramento inválida", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-checkout-legado-"));
    try {
      const arquivo = path.join(pasta, "study.json");
      const diario = await DiarioArquivo.abrir(arquivo);
      diario.guardarCheckout({ id: "legado", chave: "ana:legado", userId: "ana", plano: "estudo", valorCentavos: 1900, criadoEm: new Date().toISOString(), situacao: "expired", encerradoEm: "data inválida" });
      await diario.garantirGravado();
      const reaberto = await DiarioArquivo.abrir(arquivo);
      expect(reaberto.checkoutDe("legado")?.situacao).toBe("expired");
      expect(reaberto.checkoutDe("legado")?.encerradoEm).toBeUndefined();
    } finally {
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("não fecha checkout na memória nem no disco quando a gravação falha", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-checkout-terminal-disco-"));
    try {
      const arquivo = path.join(pasta, "study.json");
      const diario = await DiarioArquivo.abrir(arquivo);
      const agora = Date.parse("2026-10-23T12:00:00.000Z");
      await diario.guardarCheckoutConfirmado({
        id: "chk_1", chave: "ana:estudo:1", userId: "ana", plano: "estudo",
        valorCentavos: 1900, criadoEm: new Date(agora).toISOString(),
      });
      escritas.falhar = 2;
      await expect(diario.marcarCheckoutEncerradoConfirmado("chk_1", "ana", "failed")).rejects.toThrow("disco");
      expect(diario.checkoutAberto("ana", "estudo", agora)?.id).toBe("chk_1");
      expect(diario.checkoutDe("chk_1")?.situacao).toBeUndefined();
      expect(diario.checkoutDe("chk_1")?.encerradoEm).toBeUndefined();
      expect((await DiarioArquivo.abrir(arquivo)).checkoutDe("chk_1")?.situacao).toBeUndefined();
      expect(await diario.marcarCheckoutEncerradoConfirmado("chk_1", "ana", "failed")).toBe("marcado");
      expect(diario.checkoutAberto("ana", "estudo", agora)).toBeNull();
      expect((await DiarioArquivo.abrir(arquivo)).checkoutDe("chk_1")?.situacao).toBe("failed");
    } finally {
      escritas.falhar = 0;
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("lista apenas checkouts da conta, mesmo após a janela do link", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-pendentes-"));
    try {
      const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
      diario.guardarCheckout({ id: "chk_ana", chave: "ana:1", userId: "ana", plano: "estudo", valorCentavos: 1900, criadoEm: "2026-01-01T00:00:00.000Z" });
      diario.guardarCheckout({ id: "chk_bia", chave: "bia:1", userId: "bia", plano: "foco", valorCentavos: 2900, criadoEm: "2026-01-02T00:00:00.000Z" });
      expect(diario.checkoutsDoUsuario("ana").map((item) => item.id)).toEqual(["chk_ana"]);
    } finally {
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("reconhece outro evento do mesmo checkout já conciliado como repetido", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-conciliar-"));
    try {
      const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
      diario.guardarCheckout({ id: "chk_1", chave: "ana:estudo:1", userId: "ana", plano: "estudo", valorCentavos: 1900, criadoEm: "2026-10-18T12:00:00.000Z" });
      expect(diario.promover(["chk_1"], "consulta.checkout.paid:chk_1", 1900)).toBe("promovido");
      diario.confirmarPromocao();
      expect(diario.promover(["ana:estudo:1", "pay_1"], "payment.paid:pay_1", 1900)).toBe("repetido");
    } finally {
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("não reabre checkout já pago nem reutiliza sua chave", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-checkout-pago-"));
    try {
      const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
      const checkout = { id: "chk_1", chave: "ana:estudo:1", userId: "ana", plano: "estudo" as const, valorCentavos: 1900, criadoEm: "2026-10-18T12:00:00.000Z" };
      diario.guardarCheckout(checkout);
      expect(diario.promover(["chk_1"], "payment.paid:pay_1", 1900)).toBe("promovido");
      diario.confirmarPromocao();
      expect(diario.jaPediu("ana", "estudo")).toBe(true);
      await expect(diario.guardarCheckoutConfirmado(checkout)).rejects.toThrow("já foi pago");
      expect(diario.checkoutDe("chk_1")).toBeNull();
      expect(diario.checkoutPagoDoUsuario("chk_1", "ana")).toBe(true);
      expect(diario.checkoutPagoDoUsuario("chk_1", "bia")).toBe(false);
      expect(diario.checkoutPagoDoUsuario("chk_inexistente", "ana")).toBe(false);
      expect(diario.promover(["chk_1"], "checkout.paid:chk_1", 1900)).toBe("repetido");
      await diario.garantirGravado();
    } finally {
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("consultar plano e cota não recria pessoa depois da exclusão", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-plano-excluido-"));
    let diario: DiarioArquivo | null = null;
    try {
      const arquivo = path.join(pasta, "study.json");
      diario = await DiarioArquivo.abrir(arquivo);
      diario.garantirPessoa({ id: "ana", email: "ana@exemplo.com", nome: "Ana" });
      await diario.excluirUsuario("ana");
      expect(diario.pessoaExistente("ana")).toBeNull();
      expect(diario.planoDe("ana").id).toBe("livre");
      expect(diario.restantes("ana")).toBe(3);
      expect(diario.pessoaExistente("ana")).toBeNull();
      await diario.garantirGravado();
      expect((await DiarioArquivo.abrir(arquivo)).pessoaExistente("ana")).toBeNull();
    } finally {
      await diario?.gravado().catch(() => {});
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("a credencial local deixa de existir assim que a conta é excluída", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-credencial-excluida-"));
    try {
      const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
      const criada = await diario.criarContaConfirmada("Ana", "ana@exemplo.com", "senha-segura");
      if (!criada.ok) throw new Error("Conta de teste não criada");
      expect(diario.contaExiste(criada.id)).toBe(true);
      await diario.excluirUsuario(criada.id);
      expect(diario.contaExiste(criada.id)).toBe(false);
    } finally {
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("falha ao excluir uma conta não perde o chat criado por outra pessoa", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-exclusao-concorrente-"));
    try {
      const arquivo = path.join(pasta, "study.json");
      const diario = await DiarioArquivo.abrir(arquivo);
      diario.garantirPessoa({ id: "ana", email: "ana@exemplo.com" });
      await diario.gravado();

      let liberar!: () => void;
      const iniciou = new Promise<void>((resolver) => { liberar = resolver; });
      let falhar!: (erro: Error) => void;
      const espera = new Promise<void>((_, rejeitar) => { falhar = rejeitar; });
      escritas.bloquear = { iniciar: liberar, espera };

      const exclusao = diario.excluirUsuario("ana");
      const rejeicao = expect(exclusao).rejects.toThrow("disco");
      await iniciou;
      const criacao = diario.criarConfirmado("bia");
      falhar(new Error("disco"));
      await rejeicao;
      const chat = await criacao;
      expect(diario.pessoaExistente("ana")).not.toBeNull();
      expect(diario.ler("bia", chat.id)).not.toBeNull();
      const reaberto = await DiarioArquivo.abrir(arquivo);
      expect(reaberto.pessoaExistente("ana")).not.toBeNull();
      expect(reaberto.ler("bia", chat.id)).not.toBeNull();
    } finally {
      escritas.bloquear = null;
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("exclusão confirmada preserva um chat de outra pessoa criado durante a gravação", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-exclusao-e-chat-"));
    try {
      const arquivo = path.join(pasta, "study.json");
      const diario = await DiarioArquivo.abrir(arquivo);
      diario.garantirPessoa({ id: "ana", email: "ana@exemplo.com" });
      await diario.gravado();

      let avisar!: () => void;
      const iniciou = new Promise<void>((resolver) => { avisar = resolver; });
      let continuar!: () => void;
      const espera = new Promise<void>((resolver) => { continuar = resolver; });
      escritas.bloquear = { iniciar: avisar, espera };

      const exclusao = diario.excluirUsuario("ana");
      await iniciou;
      const criacao = diario.criarConfirmado("bia");
      continuar();
      const [chat] = await Promise.all([criacao, exclusao.then(() => null)]);
      if (!chat) throw new Error("Chat de teste não criado");
      expect(diario.pessoaExistente("ana")).toBeNull();
      expect(diario.ler("bia", chat.id)).not.toBeNull();
      const reaberto = await DiarioArquivo.abrir(arquivo);
      expect(reaberto.pessoaExistente("ana")).toBeNull();
      expect(reaberto.ler("bia", chat.id)).not.toBeNull();
    } finally {
      escritas.bloquear = null;
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("login Google só cria uma pessoa quando a gravação cifrada funciona", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-login-google-"));
    try {
      const arquivo = path.join(pasta, "study.json");
      const diario = await DiarioArquivo.abrir(arquivo);
      const pessoa = { id: "google-ana", email: "ana@exemplo.com", nome: "Ana", origem: "google" as const };
      escritas.falhar = 2;
      await expect(diario.garantirPessoaConfirmada(pessoa)).rejects.toThrow("disco");
      expect(diario.pessoaExistente(pessoa.id)).toBeNull();
      expect((await DiarioArquivo.abrir(arquivo)).pessoaExistente(pessoa.id)).toBeNull();

      await diario.garantirPessoaConfirmada(pessoa);
      expect((await DiarioArquivo.abrir(arquivo)).pessoaExistente(pessoa.id)?.nome).toBe("Ana");
    } finally {
      escritas.falhar = 0;
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  it("login Google restaura nome e email antigos se a atualização falha", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-login-existente-"));
    try {
      const arquivo = path.join(pasta, "study.json");
      const diario = await DiarioArquivo.abrir(arquivo);
      diario.garantirPessoa({ id: "google-ana", email: "antes@exemplo.com", nome: "Antes", origem: "google" });
      await diario.gravado();
      escritas.falhar = 2;
      await expect(diario.garantirPessoaConfirmada({ id: "google-ana", email: "depois@exemplo.com", nome: "Depois", origem: "google" }))
        .rejects.toThrow("disco");
      expect(diario.pessoaExistente("google-ana")).toMatchObject({ nome: "Antes", email: "antes@exemplo.com" });
      expect((await DiarioArquivo.abrir(arquivo)).pessoaExistente("google-ana"))
        .toMatchObject({ nome: "Antes", email: "antes@exemplo.com" });
    } finally {
      escritas.falhar = 0;
      await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });
});
