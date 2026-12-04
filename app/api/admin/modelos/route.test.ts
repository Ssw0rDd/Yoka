import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { detalheDeUso, registroDe, type Registro } from "@/lib/admin/log";
import { limparDesligados, type IdModelo } from "@/lib/tutor/modelos";

const auth = vi.hoisted(() => vi.fn());
const estado = vi.hoisted(() => ({
  desligados: [] as string[],
  registros: [] as unknown[],
  auditoria: [] as string[],
  desde: 0,
  garantirGravado: vi.fn<() => Promise<void>>(),
}));

vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/limite", () => ({ permitir: () => true }));
vi.mock("@/lib/diario/arquivo", () => ({
  diarioAtual: vi.fn(async () => ({
    bloqueioDe: () => null,
    modelosDesligadosAtuais: () => [...estado.desligados],
    registrosDoTipo: (tipo: string, desde: number) => {
      estado.desde = desde;
      return (estado.registros as Registro[]).filter((item) => item.tipo === tipo && Date.parse(item.em) >= desde);
    },
    definirModeloLigado: (id: IdModelo, ligado: boolean, adminId: string) => {
      const outros = estado.desligados.filter((item) => item !== id);
      estado.desligados = limparDesligados(ligado ? outros : [...outros, id]);
      estado.auditoria.push(`${adminId}:modelo:${id}:${ligado ? "ligado" : "desligado"}`);
      return true;
    },
    prepararReversaoPainel: () => {
      const antes = [...estado.desligados];
      return () => { estado.desligados = antes; };
    },
    garantirGravado: () => estado.garantirGravado(),
  })),
}));

import { GET, PATCH } from "./route";

const patch = (corpo: unknown) => new Request("http://localhost/api/admin/modelos", {
  method: "PATCH",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(corpo),
});

const ADMIN = { user: { id: "dona", email: "dona@yoka.dev" } };

describe("/api/admin/modelos", () => {
  beforeEach(() => {
    process.env.ADMIN_USER_IDS = "dona";
    process.env.ADMIN_EMAILS = "dona@yoka.dev";
    auth.mockReset().mockResolvedValue(ADMIN);
    estado.desligados = [];
    estado.auditoria = [];
    estado.garantirGravado.mockReset().mockResolvedValue(undefined);
    const agora = Date.now();
    estado.registros = [
      registroDe("modelo", detalheDeUso({ funcao: "escrita", modelo: "openai/gpt-oss-120b (free)", ms: 2_000, ok: true, nivel: "yoka-agil" }), agora - 60_000, "ana"),
      registroDe("modelo", detalheDeUso({ funcao: "escrita", modelo: "openai/gpt-oss-120b (free)", ms: 4_000, ok: false, nivel: "yoka-agil" }), agora - 120_000, "ana"),
      // Fora da janela de 7 dias.
      registroDe("modelo", detalheDeUso({ funcao: "escrita", modelo: "openai/gpt-oss-120b (free)", ms: 9_000, ok: true, nivel: "yoka-agil" }), agora - 8 * 86_400_000, "ana"),
    ];
  });

  afterEach(() => {
    delete process.env.ADMIN_USER_IDS;
    delete process.env.ADMIN_EMAILS;
  });

  it("quem não é admin recebe 404, no GET e no PATCH, sem mexer em nada", async () => {
    for (const sessao of [null, { user: { id: "ana", email: "ana@exemplo.com" } }]) {
      auth.mockResolvedValue(sessao);
      expect((await GET()).status).toBe(404);
      expect((await PATCH(patch({ id: "yoka-max", ligado: false }))).status).toBe(404);
    }
    expect(estado.desligados).toEqual([]);
    expect(estado.auditoria).toEqual([]);
  });

  it("GET lista os níveis com cadeia, ligado e uso dos últimos 7 dias", async () => {
    const resposta = await GET();
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("cache-control")).toBe("private, no-store");
    const { modelos } = await resposta.json();
    expect(modelos.map((modelo: { id: string }) => modelo.id)).toEqual(["yoka-leve", "yoka-agil", "yoka-pro", "yoka-max"]);
    const agil = modelos[1];
    expect(agil).toMatchObject({ nome: "Yoka Ágil", planoMinimo: "estudo", ligado: true });
    expect(agil.cadeia[0]).toBe("openai/gpt-oss-120b (free)");
    expect(agil.uso).toEqual({
      chamadas: 2,
      falhas: 1,
      msMedio: 3_000,
      porModelo: [{ modelo: "openai/gpt-oss-120b (free)", chamadas: 2, falhas: 1, msMedio: 3_000 }],
    });
    expect(Date.now() - estado.desde).toBeGreaterThanOrEqual(7 * 86_400_000);
  });

  it("PATCH desliga e liga um nível, com auditoria", async () => {
    const desligar = await PATCH(patch({ id: "yoka-max", ligado: false }));
    expect(desligar.status).toBe(200);
    const corpo = await desligar.json();
    expect(corpo.modelos.find((modelo: { id: string }) => modelo.id === "yoka-max").ligado).toBe(false);
    expect(estado.desligados).toEqual(["yoka-max"]);
    expect((await PATCH(patch({ id: "yoka-max", ligado: true }))).status).toBe(200);
    expect(estado.desligados).toEqual([]);
    expect(estado.auditoria).toEqual(["dona:modelo:yoka-max:desligado", "dona:modelo:yoka-max:ligado"]);
  });

  it("recusa nível desconhecido, corpo errado e desligar o Yoka Leve", async () => {
    expect((await PATCH(patch({ id: "yoka-ultra", ligado: false }))).status).toBe(400);
    expect((await PATCH(patch({ id: "yoka-pro" }))).status).toBe(400);
    expect((await PATCH(patch({ id: "yoka-leve", ligado: false }))).status).toBe(409);
    expect(estado.desligados).toEqual([]);
  });

  it("falha ao gravar desfaz a alteração", async () => {
    estado.garantirGravado.mockRejectedValueOnce(new Error("disco"));
    expect((await PATCH(patch({ id: "yoka-pro", ligado: false }))).status).toBe(503);
    expect(estado.desligados).toEqual([]);
  });
});
