import { createHmac } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { mkdtemp } from "node:fs/promises";
import { afterEach, describe, expect, it, vi } from "vitest";
import { adminAutorizado, semAdmin } from "@/lib/admin/emails";
import { DiarioArquivo } from "@/lib/diario/arquivo";
import { assinaturaConfere, lerEventoPago } from "./zpay";
import { diaEmSaoPaulo, inicioDoDiaEmSaoPaulo, planoVigente, precoComDesconto } from "./planos";

describe("planos", () => {
  it("o dia da lista começa à meia-noite de São Paulo", () => {
    const madrugada = Date.parse("2026-10-18T02:30:00.000Z");
    expect(diaEmSaoPaulo(madrugada)).toBe("2026-10-17");
    expect(inicioDoDiaEmSaoPaulo(madrugada)).toBe(Date.parse("2026-10-17T03:00:00.000Z"));
    expect(inicioDoDiaEmSaoPaulo(Date.parse("2026-10-18T15:00:00.000Z"))).toBe(Date.parse("2026-10-18T03:00:00.000Z"));
  });

  it("plano vencido volta para o livre", () => {
    expect(planoVigente("tutor", new Date(Date.now() - 1000).toISOString()).id).toBe("livre");
    expect(planoVigente("tutor", new Date(Date.now() + 86_400_000).toISOString()).voz).toBe(true);
    expect(planoVigente("livre", null).perguntasDia).toBe(3);
    expect(precoComDesconto(1900, 10)).toBe(1710);
    expect(precoComDesconto(1900, 0)).toBe(1900);
  });

  it("recusa desconto que deixa o plano abaixo de R$ 2", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-desconto-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    expect(diario.definirDesconto("estudo", 90, null, "admin")).toBe("Esse desconto deixa o plano abaixo de R$ 2.");
    expect(diario.precoCobrado("estudo")).toBe(1900);
    expect(diario.definirDesconto("estudo", 10, null, "admin")).toBeNull();
    expect(diario.precoCobrado("estudo")).toBe(1710);
  });

  it("permite outra extensão intencional logo após a primeira", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-estender-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    diario.garantirPessoa({ id: "ana", email: "ana@exemplo.com", nome: "Ana" });
    const agora = Date.parse("2026-10-19T12:00:00.000Z");
    diario.definirPlano("ana", "estudo", "2026-11-19T12:00:00.000Z", "admin");
    expect(diario.estender("ana", 30, "admin", agora)).toBeNull();
    const meio = diario.pessoaExistente("ana")?.planoAte;
    expect(diario.estender("ana", 30, "admin", agora + 1_000)).toBeNull();
    expect(Date.parse(diario.pessoaExistente("ana")?.planoAte ?? "") - Date.parse(meio ?? "")).toBe(30 * 86_400_000);
  });

  it("desfaz desconto, anúncio e frase se a gravação não entra", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-painel-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    const desfazer = diario.prepararReversaoPainel();
    expect(diario.definirDesconto("estudo", 10, null, "admin")).toBeNull();
    diario.publicarAnuncio("Olá turma", 2, "admin");
    expect(diario.definirMensagensEspera({ fala: "Pensando na lição" }, "admin")).toBe(true);
    desfazer();
    expect(diario.precoCobrado("estudo")).toBe(1900);
    expect(diario.anuncioAtual()).toBeNull();
    expect(diario.mensagensEsperaAtuais()).toEqual({});
    expect(diario.listarAuditoria()).toEqual([]);
  });

  it("a cota é do dia em São Paulo e o valor errado não promove", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-plano-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    diario.garantirPessoa({ id: "ana", email: "ana@exemplo.com", nome: "Ana" });
    const hoje = Date.parse("2026-10-17T15:00:00.000Z");
    diario.definirPlano("ana", "estudo", "2026-10-01T00:00:00.000Z", "admin");
    expect(diario.planoDe("ana", hoje).id).toBe("livre");
    const amanha = Date.parse("2026-10-18T15:00:00.000Z");
    expect(diaEmSaoPaulo(hoje)).not.toBe(diaEmSaoPaulo(amanha));
    expect(diario.reservarPergunta("ana", hoje)).toBe(true);
    expect(diario.reservarPergunta("ana", hoje)).toBe(true);
    expect(diario.reservarPergunta("ana", hoje)).toBe(true);
    expect(diario.reservarPergunta("ana", hoje)).toBe(false);
    expect(diario.reservarPergunta("ana", amanha)).toBe(true);

    diario.guardarCheckout({
      id: "chk_1",
      chave: "ana:estudo:1",
      userId: "ana",
      plano: "estudo",
      valorCentavos: 1900,
      criadoEm: new Date().toISOString(),
    });
    expect(diario.promover(["chk_1"], "payment.paid:p1", 100, hoje)).toBe("valor");
    expect(diario.planoDe("ana", hoje).id).toBe("livre");
    expect(diario.promover(["chk_1"], "payment.paid:p1", 1900, hoje)).toBe("repetido");
    expect(diario.promover(["ana:estudo:1"], "checkout.paid:c1", 1900, hoje)).toBe("promovido");
    expect(diario.planoDe("ana", hoje).id).toBe("estudo");
    expect(diario.promover(["chk_1"], "payment.paid:p2", 1900, hoje)).toBe("repetido");
    const chaveAnterior = process.env.DATA_KEY;
    process.env.DATA_KEY = Buffer.alloc(32, 7).toString("base64");
    try {
      await diario.garantirGravado();
      diario.confirmarPromocao();
      const reaberto = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
      expect(reaberto.planoDe("ana", hoje).id).toBe("estudo");
    } finally {
      if (chaveAnterior === undefined) delete process.env.DATA_KEY;
      else process.env.DATA_KEY = chaveAnterior;
    }
  });

  it("um pagamento que chega antes do checkout ainda pode promover depois", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-cedo-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    diario.garantirPessoa({ id: "ana", email: "ana@exemplo.com", nome: "Ana" });
    const hoje = Date.parse("2026-10-17T15:00:00.000Z");
    expect(diario.promover(["chk_1"], "payment.paid:cedo", 1900, hoje)).toBe("ausente");
    diario.guardarCheckout({
      id: "chk_1",
      chave: "ana:estudo:1",
      userId: "ana",
      plano: "estudo",
      valorCentavos: 1900,
      criadoEm: new Date().toISOString(),
    });
    expect(diario.promover(["chk_1"], "payment.paid:cedo", 1900, hoje)).toBe("promovido");
    expect(diario.planoDe("ana", hoje).id).toBe("estudo");
  });

  it("o anúncio perde HTML", async () => {
    const pasta = await mkdtemp(path.join(os.tmpdir(), "yoka-plano-"));
    const diario = await DiarioArquivo.abrir(path.join(pasta, "study.json"));
    const anuncio = diario.publicarAnuncio("<b>Olá</b> turma", 2, "admin");
    expect(anuncio?.texto).toBe("Olá turma");
  });
});

describe("webhook", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("recusa assinatura velha ou trocada e lê só o pago", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-17T12:00:00.000Z"));
    const corpo = JSON.stringify({
      event: "checkout.paid",
      data: { id: "pay_1", status: "paid", amount: 19, idempotencyKey: "ana:estudo:1", checkout: { id: "chk_1" } },
    });
    const carimbo = String(Math.floor(Date.now() / 1000));
    const assinatura = createHmac("sha256", "segredo").update(`${carimbo}.${corpo}`).digest("hex");
    expect(assinaturaConfere("segredo", carimbo, corpo, assinatura)).toBe(true);
    expect(assinaturaConfere("segredo", carimbo, corpo, "0".repeat(assinatura.length))).toBe(false);
    expect(assinaturaConfere("segredo", String(Number(carimbo) - 600), corpo, assinatura)).toBe(false);
    expect(lerEventoPago(corpo)).toMatchObject({ valorCentavos: 1900, pistas: ["chk_1", "ana:estudo:1", "pay_1"] });
    expect(lerEventoPago(JSON.stringify({ event: "checkout.expired", data: { id: "x", status: "expired", amount: 19 } }))).toBeNull();
  });
});

describe("admin", () => {
  it("exige identidade e e-mail permitidos; quem não está na lista recebe 404", () => {
    const emailsAnteriores = process.env.ADMIN_EMAILS;
    const idsAnteriores = process.env.ADMIN_USER_IDS;
    try {
      process.env.ADMIN_EMAILS = "dona@yoka.dev, Outra@yoka.dev";
      process.env.ADMIN_USER_IDS = "id-da-dona, id-da-outra";
      expect(adminAutorizado("outra@yoka.dev", "id-da-outra")).toBe(true);
      expect(adminAutorizado("outra@yoka.dev", "id-da-visita")).toBe(false);
      expect(adminAutorizado("visita@yoka.dev", "id-da-outra")).toBe(false);
      expect(adminAutorizado(null, "id-da-outra")).toBe(false);
      expect(semAdmin().status).toBe(404);
    } finally {
      if (emailsAnteriores === undefined) delete process.env.ADMIN_EMAILS;
      else process.env.ADMIN_EMAILS = emailsAnteriores;
      if (idsAnteriores === undefined) delete process.env.ADMIN_USER_IDS;
      else process.env.ADMIN_USER_IDS = idsAnteriores;
    }
  });
});
