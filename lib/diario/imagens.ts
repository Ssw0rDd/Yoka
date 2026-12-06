// Imagens que o aluno manda no chat, cifradas em data/imagens, fora do caderno.
// O caderno guarda só o id e a descrição que o modelo de visão fez; o arquivo fica aqui.
import { createHash } from "node:crypto";
import path from "node:path";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { cifrarBytes, decifrarBytes } from "./cifra";

// O navegador reduz a imagem antes de mandar (lado maior até 1600 px, JPEG). Isto é o teto do servidor.
export const TETO_IMAGEM = 1_500_000;
const LADO_MAXIMO = 4096;
const ID_IMAGEM = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type ImagemLimpa = { bytes: Buffer; largura: number; altura: number };

export function idDeImagemValido(id: unknown): id is string {
  return typeof id === "string" && ID_IMAGEM.test(id);
}

// SOF0 a SOF15, menos DHT (C4), JPG (C8) e DAC (CC), que usam a mesma faixa de marcadores.
function ehSof(marcador: number) {
  return marcador >= 0xc0 && marcador <= 0xcf && marcador !== 0xc4 && marcador !== 0xc8 && marcador !== 0xcc;
}

// Reescreve o JPEG sem APP1 a APP15 e sem comentário: some EXIF (com GPS e modelo do celular),
// XMP, ICC e o que mais vier nesses blocos. A imagem em si (tabelas e dados) fica igual.
// Arquivo que não é JPEG, está cortado ou passa do tamanho de lado aceito: null.
export function limparJpeg(bytes: Buffer): ImagemLimpa | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const partes: Buffer[] = [bytes.subarray(0, 2)];
  let largura = 0;
  let altura = 0;
  let i = 2;
  while (i < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    // Bytes 0xFF repetidos antes de um marcador são preenchimento.
    while (i + 1 < bytes.length && bytes[i + 1] === 0xff) i += 1;
    if (i + 1 >= bytes.length) return null;
    const marcador = bytes[i + 1]!;
    if (marcador === 0xd9) return null; // Fim antes dos dados da imagem.
    if ((marcador >= 0xd0 && marcador <= 0xd7) || marcador === 0x01) {
      partes.push(bytes.subarray(i, i + 2));
      i += 2;
      continue;
    }
    if (i + 4 > bytes.length) return null;
    const tamanho = (bytes[i + 2]! << 8) | bytes[i + 3]!;
    if (tamanho < 2 || i + 2 + tamanho > bytes.length) return null;
    const segmento = bytes.subarray(i, i + 2 + tamanho);
    if (ehSof(marcador)) {
      if (tamanho < 7) return null;
      altura = (bytes[i + 5]! << 8) | bytes[i + 6]!;
      largura = (bytes[i + 7]! << 8) | bytes[i + 8]!;
    }
    if (marcador === 0xda) {
      // Início dos dados: daqui ao fim é a imagem comprimida.
      if (!largura || !altura || largura > LADO_MAXIMO || altura > LADO_MAXIMO) return null;
      partes.push(bytes.subarray(i));
      return { bytes: Buffer.concat(partes), largura, altura };
    }
    const descartar = (marcador >= 0xe1 && marcador <= 0xef) || marcador === 0xfe;
    if (!descartar) partes.push(segmento);
    i += 2 + tamanho;
  }
  return null;
}

// A imagem chega no pedido do turno em base64 (sem o prefixo data:). Só JPEG, até TETO_IMAGEM.
export function imagemDoPedido(base64: string): ImagemLimpa | null {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return null;
  // Conta antes de decodificar, para um pedido gigante não ocupar memória à toa.
  if (Math.floor((base64.length * 3) / 4) > TETO_IMAGEM + 3) return null;
  const bytes = Buffer.from(base64, "base64");
  if (!bytes.length || bytes.length > TETO_IMAGEM) return null;
  return limparJpeg(bytes);
}

// Pasta pelo hash do id da pessoa, para o id não aparecer no disco (como as fotos de perfil).
function pastaDe(userId: string) {
  const nome = createHash("sha256").update(userId).digest("hex");
  return path.join(process.cwd(), "data", "imagens", nome);
}

function caminho(userId: string, id: string) {
  if (!idDeImagemValido(id)) throw new Error("id de imagem inválido");
  return path.join(pastaDe(userId), id);
}

export async function gravarImagem(userId: string, id: string, bytes: Buffer) {
  const arquivo = caminho(userId, id);
  await mkdir(path.dirname(arquivo), { recursive: true });
  await writeFile(arquivo, cifrarBytes(bytes));
}

export async function lerImagem(userId: string, id: string): Promise<Buffer | null> {
  if (!idDeImagemValido(id)) return null;
  try {
    return decifrarBytes(await readFile(caminho(userId, id)));
  } catch {
    return null;
  }
}

// Apagar é melhor esforço: arquivo que já não existe não é erro.
export async function apagarImagens(userId: string, ids: readonly string[]) {
  await Promise.all(ids.filter(idDeImagemValido).map((id) => rm(caminho(userId, id), { force: true }).catch(() => {})));
}

export async function apagarImagensDoUsuario(userId: string) {
  await rm(pastaDe(userId), { recursive: true, force: true });
}

export function idsDeImagens(chat: { messages?: readonly { imagem?: { id: string } }[] }): string[] {
  return (chat.messages ?? []).flatMap((mensagem) => (mensagem.imagem && idDeImagemValido(mensagem.imagem.id) ? [mensagem.imagem.id] : []));
}
