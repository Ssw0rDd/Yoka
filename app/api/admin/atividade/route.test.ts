import { describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  indicador: "inicial",
  mensagens: "inicial",
  gravar: vi.fn<() => Promise<void>>(),
}));

vi.mock("@/lib/admin/acesso", () => ({
  exigirAdmin: async () => ({
    ok: true, userId: "dona",
    diario: {
      prepararReversaoPainel: () => {
        const anterior = estado.indicador;
        const mensagensAnteriores = estado.mensagens;
        return () => { estado.indicador = anterior; estado.mensagens = mensagensAnteriores; };
      },
      definirAtividadeVisual: (valor: { indicador: string }) => {
        estado.indicador = valor.indicador;
        return true;
      },
      garantirGravado: () => estado.gravar(),
      atividadeVisualAtual: () => ({ indicador: estado.indicador }),
      definirMensagensEspera: (valor: { inicio: string }) => {
        estado.mensagens = valor.inicio;
        return true;
      },
      mensagensEsperaAtuais: () => ({ inicio: estado.mensagens }),
    },
  }),
}));
vi.mock("@/lib/limite", () => ({ permitir: () => true }));

import { PUT } from "./route";
import { PUT as PUTMensagens } from "../mensagens/route";

function pedido(indicador: string) {
  return new Request("http://localhost/api/admin/atividade", {
    method: "PUT", headers: { "content-type": "application/json" },
    body: JSON.stringify({ indicador }),
  });
}

describe("alterações simultâneas do painel", () => {
  it("falha anterior não desfaz uma configuração posterior confirmada", async () => {
    estado.indicador = "inicial";
    estado.gravar.mockReset();
    let iniciarPrimeira!: () => void;
    let falharPrimeira!: (erro: Error) => void;
    const primeiraIniciada = new Promise<void>((resolver) => { iniciarPrimeira = resolver; });
    estado.gravar.mockImplementationOnce(() => {
      iniciarPrimeira();
      return new Promise<void>((_resolver, rejeitar) => { falharPrimeira = rejeitar; });
    }).mockResolvedValue(undefined);

    const primeira = PUT(pedido("primeiro"));
    await primeiraIniciada;
    const segunda = PUT(pedido("segundo"));
    await new Promise((resolver) => setTimeout(resolver, 0));
    falharPrimeira(new Error("disco"));

    expect((await primeira).status).toBe(503);
    expect((await segunda).status).toBe(200);
    expect(estado.indicador).toBe("segundo");
  });

  it("falha na atividade não apaga mensagens de espera confirmadas", async () => {
    estado.indicador = "inicial";
    estado.mensagens = "inicial";
    estado.gravar.mockReset();
    let iniciarPrimeira!: () => void;
    let falharPrimeira!: (erro: Error) => void;
    const primeiraIniciada = new Promise<void>((resolver) => { iniciarPrimeira = resolver; });
    estado.gravar.mockImplementationOnce(() => {
      iniciarPrimeira();
      return new Promise<void>((_resolver, rejeitar) => { falharPrimeira = rejeitar; });
    }).mockResolvedValue(undefined);

    const primeira = PUT(pedido("primeiro"));
    await primeiraIniciada;
    const segunda = PUTMensagens(new Request("http://localhost/api/admin/mensagens", {
      method: "PUT", headers: { "content-type": "application/json" },
      body: JSON.stringify({ inicio: "segundo" }),
    }));
    await new Promise((resolver) => setTimeout(resolver, 0));
    falharPrimeira(new Error("disco"));

    expect((await primeira).status).toBe(503);
    expect((await segunda).status).toBe(200);
    expect(estado.mensagens).toBe("segundo");
  });
});
