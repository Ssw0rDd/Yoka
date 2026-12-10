import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const salAusente = Buffer.from("0123456789abcdef");
const MAX_HASHES_PENDENTES = 16;

type ContaHashes = { pendentes: number };

function contaHashes(): ContaHashes {
  const proc = process as typeof process & { __yokaHashes?: ContaHashes };
  proc.__yokaHashes ??= { pendentes: 0 };
  return proc.__yokaHashes;
}

export function hashLotado(): boolean {
  return contaHashes().pendentes >= MAX_HASHES_PENDENTES;
}

async function derivar(senha: string, sal: Buffer): Promise<Buffer | null> {
  const conta = contaHashes();
  if (conta.pendentes >= MAX_HASHES_PENDENTES) return null;
  conta.pendentes += 1;
  try {
    return await new Promise<Buffer>((resolver, rejeitar) => {
      scrypt(senha, sal, 32, (erro, hash) => {
        if (erro) rejeitar(erro);
        else resolver(hash);
      });
    });
  } finally {
    conta.pendentes -= 1;
  }
}

export async function gerarSenha(senha: string): Promise<string> {
  const sal = randomBytes(16);
  const hash = await derivar(senha, sal);
  if (!hash) throw new Error("Capacidade de hash esgotada.");
  return `${sal.toString("base64")}.${hash.toString("base64")}`;
}

export async function gastarSenha(senha: string) {
  await derivar(senha, salAusente);
}

export async function confereSenha(senha: string, guardada: string): Promise<boolean> {
  const [sal, hash] = guardada.split(".");
  if (!sal || !hash) return false;
  const calculado = await derivar(senha, Buffer.from(sal, "base64"));
  if (!calculado) return false;
  const alvo = Buffer.from(hash, "base64");
  if (calculado.length !== alvo.length) return false;
  return timingSafeEqual(calculado, alvo);
}
