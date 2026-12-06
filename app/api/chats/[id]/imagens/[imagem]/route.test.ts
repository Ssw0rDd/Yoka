import { beforeEach, expect, it, vi } from "vitest";

const ID = "11111111-2222-4333-8444-555555555555";
const abrirChat = vi.hoisted(() => vi.fn());
const lerImagem = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api/chat", () => ({ abrirChat }));
vi.mock("@/lib/diario/imagens", async (original) => ({
  ...(await original<typeof import("@/lib/diario/imagens")>()),
  lerImagem,
}));

import { GET } from "./route";

const pedir = (imagem: string) => GET(new Request(`http://localhost/api/chats/c1/imagens/${imagem}`), { params: Promise.resolve({ id: "c1", imagem }) });

beforeEach(() => {
  abrirChat.mockReset();
  abrirChat.mockResolvedValue({ ok: true, userId: "ana", chat: { messages: [{ id: "m1", role: "aluno", text: "", imagem: { id: ID, descricao: "" } }] } });
  lerImagem.mockReset();
  lerImagem.mockResolvedValue(Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
});

it("entrega a imagem do chat ao dono, como JPEG e sem cache compartilhado", async () => {
  const resposta = await pedir(ID);
  expect(resposta.status).toBe(200);
  expect(resposta.headers.get("content-type")).toBe("image/jpeg");
  expect(resposta.headers.get("cache-control")).toContain("private");
  expect(resposta.headers.get("x-content-type-options")).toBe("nosniff");
  expect(Buffer.from(await resposta.arrayBuffer())).toEqual(Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
  expect(lerImagem).toHaveBeenCalledWith("ana", ID);
  expect(abrirChat).toHaveBeenCalledWith("c1", "leitura");
});

it("chat de outra pessoa devolve o 404 do abrirChat", async () => {
  abrirChat.mockResolvedValue({ ok: false, resposta: new Response(null, { status: 404 }) });
  expect((await pedir(ID)).status).toBe(404);
  expect(lerImagem).not.toHaveBeenCalled();
});

it("imagem que não está numa mensagem deste chat é 404, mesmo que o arquivo exista", async () => {
  expect((await pedir("aaaaaaaa-2222-4333-8444-555555555555")).status).toBe(404);
  expect(lerImagem).not.toHaveBeenCalled();
});

it("id fora do formato é 404 sem abrir o chat", async () => {
  expect((await pedir("..%2F..%2Fsegredo")).status).toBe(404);
  expect(abrirChat).not.toHaveBeenCalled();
});

it("arquivo que sumiu do disco é 404", async () => {
  lerImagem.mockResolvedValue(null);
  expect((await pedir(ID)).status).toBe(404);
});
