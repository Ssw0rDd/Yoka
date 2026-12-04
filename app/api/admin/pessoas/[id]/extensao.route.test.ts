import { beforeEach, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({ ate: "2026-11-01T00:00:00.000Z", extensoes: 0, falharGravacao: false }));
const diario = vi.hoisted(() => ({
  pessoaExistente: () => ({ planoAte: estado.ate }),
  planoDe: () => ({ id: "estudo" }),
  prepararReversao: () => {
    const anterior = estado.ate;
    return () => { estado.ate = anterior; };
  },
  estender: (_id: string, dias: number) => {
    estado.extensoes += 1;
    estado.ate = new Date(Date.parse(estado.ate) + dias * 86_400_000).toISOString();
    return null;
  },
  garantirGravado: async () => {
    if (estado.falharGravacao) throw new Error("disco");
  },
  listarPessoas: () => [{ id: "aluna", planoAte: estado.ate }],
  listarAuditoria: () => estado.extensoes > 0 ? [{ adminId: "admin", acao: "estender", alvo: "aluna:30" }] : [],
}));

vi.mock("@/lib/admin/acesso", () => ({
  exigirAdmin: async () => ({ ok: true, userId: "admin", diario }),
}));

import { PATCH } from "./route";

function pedido(planoAteEsperado: string) {
  return new Request("http://localhost/api/admin/pessoas/aluna", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ dias: 30, planoAteEsperado }),
  });
}

beforeEach(() => {
  estado.ate = "2026-11-01T00:00:00.000Z";
  estado.extensoes = 0;
  estado.falharGravacao = false;
});

it("falha de gravação devolve a validade anterior e permite tentar de novo", async () => {
  const contexto = { params: Promise.resolve({ id: "aluna" }) };
  const validadeVista = estado.ate;
  estado.falharGravacao = true;
  expect((await PATCH(pedido(validadeVista), contexto)).status).toBe(503);
  expect(estado.ate).toBe(validadeVista);

  estado.falharGravacao = false;
  expect((await PATCH(pedido(validadeVista), contexto)).status).toBe(200);
  expect(estado.ate).toBe("2026-12-01T00:00:00.000Z");
});

it("duas abas com a mesma validade não somam 60 dias", async () => {
  const validadeVista = estado.ate;
  const contexto = { params: Promise.resolve({ id: "aluna" }) };
  const [primeira, segunda] = await Promise.all([
    PATCH(pedido(validadeVista), contexto),
    PATCH(pedido(validadeVista), contexto),
  ]);
  expect([primeira.status, segunda.status].sort()).toEqual([200, 409]);
  expect(estado.extensoes).toBe(1);
  expect(estado.ate).toBe("2026-12-01T00:00:00.000Z");

  const novaExtensao = await PATCH(pedido(estado.ate), contexto);
  expect(novaExtensao.status).toBe(200);
  expect(estado.ate).toBe("2026-12-31T00:00:00.000Z");
});
