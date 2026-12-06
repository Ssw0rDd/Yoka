import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { apagarImagens, apagarImagensDoUsuario, gravarImagem, idsDeImagens, imagemDoPedido, lerImagem, limparJpeg, TETO_IMAGEM } from "./imagens";

const seg = (marcador: number, corpo: number[]) => {
  const tamanho = corpo.length + 2;
  return Buffer.from([0xff, marcador, tamanho >> 8, tamanho & 0xff, ...corpo]);
};

// JPEG de estrutura válida: SOI, APP0 (JFIF), APP1 (EXIF com "GPS"), comentário, DQT, SOF0 e SOS com dados.
function jpeg({ largura = 640, altura = 480, comExif = true } = {}) {
  const exif = [...Buffer.from("Exif\0\0GPS-23.5,-46.6;Modelo-Celular")];
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    seg(0xe0, [...Buffer.from("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 0, 0]),
    ...(comExif ? [seg(0xe1, exif), seg(0xfe, [...Buffer.from("comentario secreto")])] : []),
    seg(0xdb, [0, ...Array.from({ length: 64 }, () => 1)]),
    seg(0xc0, [8, altura >> 8, altura & 0xff, largura >> 8, largura & 0xff, 1, 1, 0x11, 0]),
    seg(0xda, [1, 1, 0, 0, 0x3f, 0]),
    Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd9]),
  ]);
}

describe("limparJpeg", () => {
  it("tira EXIF e comentário e mantém o resto byte a byte", () => {
    const original = jpeg();
    const limpa = limparJpeg(original);
    expect(limpa).not.toBeNull();
    expect(limpa!.largura).toBe(640);
    expect(limpa!.altura).toBe(480);
    const texto = limpa!.bytes.toString("latin1");
    expect(texto).not.toContain("GPS");
    expect(texto).not.toContain("Modelo-Celular");
    expect(texto).not.toContain("comentario secreto");
    expect(texto).toContain("JFIF");
    // Sem os blocos descartados, o resultado é igual ao JPEG feito sem eles.
    expect(limpa!.bytes.equals(jpeg({ comExif: false }))).toBe(true);
  });

  it("recusa o que não é JPEG, JPEG cortado e lado gigante", () => {
    expect(limparJpeg(Buffer.from("\x89PNG\r\n\x1a\n0000", "latin1"))).toBeNull();
    expect(limparJpeg(Buffer.from([0xff, 0xd8]))).toBeNull();
    const inteiro = jpeg();
    expect(limparJpeg(inteiro.subarray(0, 40))).toBeNull();
    expect(limparJpeg(jpeg({ largura: 5000 }))).toBeNull();
    // Fim de imagem antes dos dados.
    expect(limparJpeg(Buffer.from([0xff, 0xd8, 0xff, 0xd9]))).toBeNull();
  });
});

describe("imagemDoPedido", () => {
  it("aceita base64 de JPEG e devolve limpo", () => {
    const limpa = imagemDoPedido(jpeg().toString("base64"));
    expect(limpa?.bytes.toString("latin1")).not.toContain("GPS");
  });

  it("recusa base64 malformado, vazio e acima do teto sem decodificar", () => {
    expect(imagemDoPedido("isto não é base64!")).toBeNull();
    expect(imagemDoPedido("")).toBeNull();
    expect(imagemDoPedido("A".repeat(Math.ceil(TETO_IMAGEM / 3) * 4 + 400))).toBeNull();
    expect(imagemDoPedido(Buffer.from("texto qualquer").toString("base64"))).toBeNull();
  });
});

describe("arquivos cifrados em data/imagens", () => {
  let pasta: string;
  let antes: string;
  const chaveAntes = process.env.DATA_KEY;
  beforeAll(async () => {
    antes = process.cwd();
    pasta = await mkdtemp(path.join(tmpdir(), "yoka-imagens-"));
    process.chdir(pasta);
    process.env.DATA_KEY = Buffer.alloc(32, 7).toString("base64");
  });
  afterAll(async () => {
    process.chdir(antes);
    await rm(pasta, { recursive: true, force: true });
    if (chaveAntes === undefined) delete process.env.DATA_KEY;
    else process.env.DATA_KEY = chaveAntes;
  });

  it("grava cifrado, lê de volta, separa por pessoa e apaga", async () => {
    const id = "11111111-2222-4333-8444-555555555555";
    const bytes = jpeg({ comExif: false });
    await gravarImagem("pessoa-a", id, bytes);
    expect((await lerImagem("pessoa-a", id))?.equals(bytes)).toBe(true);
    // Outra pessoa com o mesmo id não acha nada.
    expect(await lerImagem("pessoa-b", id)).toBeNull();
    // No disco não fica nem o id da pessoa nem a imagem em claro.
    const [subpasta] = await readdir(path.join(pasta, "data", "imagens"));
    expect(subpasta).not.toContain("pessoa-a");
    const noDisco = await readFile(path.join(pasta, "data", "imagens", subpasta!, id));
    expect(noDisco.includes(Buffer.from("JFIF"))).toBe(false);
    await apagarImagens("pessoa-a", [id]);
    expect(await lerImagem("pessoa-a", id)).toBeNull();
  });

  it("apaga tudo de uma pessoa e recusa id fora do formato", async () => {
    const ids = ["aaaaaaaa-2222-4333-8444-555555555555", "bbbbbbbb-2222-4333-8444-555555555555"];
    for (const id of ids) await gravarImagem("pessoa-c", id, jpeg());
    await apagarImagensDoUsuario("pessoa-c");
    for (const id of ids) expect(await lerImagem("pessoa-c", id)).toBeNull();
    expect(await lerImagem("pessoa-c", "../../../etc/passwd")).toBeNull();
    await expect(gravarImagem("pessoa-c", "../fora", jpeg())).rejects.toThrow("inválido");
  });

  it("lista os ids das imagens de um chat", () => {
    expect(idsDeImagens({
      messages: [
        { imagem: { id: "aaaaaaaa-2222-4333-8444-555555555555" } },
        {},
        { imagem: { id: "nao-e-uuid" } },
      ],
    })).toEqual(["aaaaaaaa-2222-4333-8444-555555555555"]);
  });
});
