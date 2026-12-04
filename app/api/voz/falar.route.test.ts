import { beforeEach, describe, expect, it, vi } from "vitest";
import { esquecerLimite } from "@/lib/limite";

const falarTexto = vi.hoisted(() => vi.fn<(texto: string) => Promise<Uint8Array>>(async () => new Uint8Array([1, 2, 3])));
const registrarVoz = vi.hoisted(() => vi.fn(async () => {}));
const plano = vi.hoisted(() => ({ voz: true }));

vi.mock("@/lib/identidade/sessao", () => ({ usuarioId: async () => "ana-falar" }));
vi.mock("@/lib/api/bloqueio", () => ({ freioBloqueio: async () => null }));
vi.mock("@/lib/api/manutencao", () => ({ freioManutencao: async () => null }));
vi.mock("@/lib/diario/arquivo", () => ({ diarioAtual: async () => ({ planoDe: () => ({ voz: plano.voz }) }) }));
vi.mock("@/lib/voz/remoto", () => ({ falarTexto }));
vi.mock("@/lib/admin/uso", () => ({ registrarVoz }));

import { POST } from "./falar/route";

function pedido(texto: unknown) {
  return new Request("http://localhost/api/voz/falar", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ texto }),
  });
}

describe("leitura em voz por bloco", () => {
  beforeEach(() => {
    esquecerLimite("fala-ana-falar");
    falarTexto.mockClear();
    registrarVoz.mockClear();
    plano.voz = true;
  });

  it("aceita uma leitura por bloco: 45 por minuto, a 46ª espera", async () => {
    for (let vez = 0; vez < 45; vez += 1) {
      expect((await POST(pedido(`Bloco ${vez}.`))).status).toBe(200);
    }
    const passou = await POST(pedido("Mais um."));
    expect(passou.status).toBe(429);
    expect(falarTexto).toHaveBeenCalledTimes(45);
  });

  it("continua só no plano Tutor", async () => {
    plano.voz = false;
    expect((await POST(pedido("Oi."))).status).toBe(429);
    expect(falarTexto).not.toHaveBeenCalled();
  });

  it("o teto e o registro contam só o que se ouve, e as marcas chegam inteiras", async () => {
    const fala = `[sussurro] ${"[enfase]um[/enfase] ".repeat(3)}${"b".repeat(580)}.`;
    expect((await POST(pedido(fala))).status).toBe(200);
    const enviado = falarTexto.mock.calls[0]![0];
    expect(enviado.startsWith("[sussurro] [enfase]um[/enfase]")).toBe(true);
    expect(enviado.endsWith(`${"b".repeat(580)}.`)).toBe(true);
    expect(registrarVoz).toHaveBeenCalledWith("ana-falar", "leitura: 590 caracteres");
  });

  it("texto só de marca não é leitura", async () => {
    expect((await POST(pedido("[sussurro] [enfase] [/enfase]"))).status).toBe(400);
    expect(falarTexto).not.toHaveBeenCalled();
  });
});
