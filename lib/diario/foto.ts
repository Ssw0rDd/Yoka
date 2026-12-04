// Foto de perfil, cifrada em data/fotos, fora do caderno.
import { createHash } from "node:crypto";
import path from "node:path";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { cifrar, decifrar } from "./cifra";

// Nome do arquivo é o hash do id, para o id não aparecer no disco.
function caminho(userId: string) {
  const nome = createHash("sha256").update(userId).digest("hex");
  return path.join(process.cwd(), "data", "fotos", nome);
}

// Pelos bytes iniciais, não pelo tipo que o navegador declarou.
export function tipoDaFoto(bytes: Buffer): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export async function gravarFoto(userId: string, bytes: Buffer) {
  const arquivo = caminho(userId);
  await mkdir(path.dirname(arquivo), { recursive: true });
  // cifrar() recebe texto, então a imagem vai em base64.
  await writeFile(arquivo, cifrar(bytes.toString("base64")));
}

export async function lerFoto(userId: string): Promise<{ bytes: Buffer; tipo: "image/jpeg" | "image/png" | "image/webp" } | null> {
  try {
    const bruto = await readFile(caminho(userId));
    const bytes = Buffer.from(decifrar(bruto), "base64");
    const tipo = tipoDaFoto(bytes);
    if (!tipo) return null;
    return { bytes, tipo };
  } catch {
    return null;
  }
}

export async function apagarFoto(userId: string) {
  await rm(caminho(userId), { force: true });
}
