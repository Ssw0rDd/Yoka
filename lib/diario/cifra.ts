// Cifra AES-256-GCM dos arquivos em data/ (caderno, fotos).
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

// Mudar MAGIA ou SAL deixa ilegível tudo o que já foi gravado.
const MAGIA = "YOKA1";
const SAL = "yoka-dados-v1";
let chavePronta: Buffer | null = null;

// 32 bytes. DATA_KEY em base64, ou uma derivação de AUTH_SECRET para o site que já roda.
export function chaveDosDados(): Buffer {
  if (chavePronta) return chavePronta;
  const direta = process.env.DATA_KEY?.trim();
  if (direta) {
    const buf = Buffer.from(direta, "base64");
    if (buf.length !== 32) throw new Error("DATA_KEY precisa ter 32 bytes em base64.");
    chavePronta = buf;
    return buf;
  }
  const segredo = process.env.AUTH_SECRET;
  if (!segredo?.trim()) throw new Error("DATA_KEY ou AUTH_SECRET é obrigatório para cifrar o caderno.");
  chavePronta = scryptSync(segredo, SAL, 32);
  return chavePronta;
}

export function cifrar(texto: string, chave: Buffer = chaveDosDados()): Buffer {
  return cifrarBytes(Buffer.from(texto, "utf8"), chave);
}

export function decifrar(arquivo: Buffer, chave: Buffer = chaveDosDados()): string {
  return decifrarBytes(arquivo, chave).toString("utf8");
}

// Bytes sem passar por texto: imagem cifrada não cresce um terço com base64.
export function cifrarBytes(bytes: Buffer, chave: Buffer = chaveDosDados()): Buffer {
  const iv = randomBytes(12);
  const cifra = createCipheriv("aes-256-gcm", chave, iv);
  const corpo = Buffer.concat([cifra.update(bytes), cifra.final()]);
  const tag = cifra.getAuthTag();
  // Formato no disco: "YOKA1" (5) + iv (12) + tag (16) + corpo cifrado.
  return Buffer.concat([Buffer.from(MAGIA), iv, tag, corpo]);
}

export function decifrarBytes(arquivo: Buffer, chave: Buffer = chaveDosDados()): Buffer {
  if (arquivo.subarray(0, MAGIA.length).toString("utf8") !== MAGIA) {
    throw new Error("Caderno ilegível.");
  }
  const iv = arquivo.subarray(5, 17);
  const tag = arquivo.subarray(17, 33);
  const corpo = arquivo.subarray(33);
  const cifra = createDecipheriv("aes-256-gcm", chave, iv);
  // Chave errada ou arquivo adulterado faz o final() lançar.
  cifra.setAuthTag(tag);
  return Buffer.concat([cifra.update(corpo), cifra.final()]);
}

// Caderno antigo, gravado em JSON puro antes da cifra.
export function textoClaro(bruto: Buffer): boolean {
  const inicio = bruto.subarray(0, 1).toString("utf8");
  return inicio === "{" || inicio === " " || inicio === "\n" || inicio === "\r";
}
