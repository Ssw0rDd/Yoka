import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// Hash de senha com scrypt. Guardado como "sal.hash" em base64.
// Sal fixo só para gastarSenha; nada é guardado com ele.
const salAusente = Buffer.from("0123456789abcdef");
// scrypt pesa na CPU; acima disso recusa em vez de enfileirar, para uma rajada de logins não derrubar o processo.
const MAX_HASHES_PENDENTES = 16;
let hashesPendentes = 0;

async function derivar(senha: string, sal: Buffer): Promise<Buffer | null> {
  if (hashesPendentes >= MAX_HASHES_PENDENTES) return null;
  hashesPendentes += 1;
  try {
    return await new Promise<Buffer>((resolver, rejeitar) => {
      scrypt(senha, sal, 32, (erro, hash) => {
        if (erro) rejeitar(erro);
        else resolver(hash);
      });
    });
  } finally {
    hashesPendentes -= 1;
  }
}

export async function gerarSenha(senha: string): Promise<string> {
  const sal = randomBytes(16);
  const hash = await derivar(senha, sal);
  if (!hash) throw new Error("Capacidade de hash esgotada.");
  return `${sal.toString("base64")}.${hash.toString("base64")}`;
}

// Faz o mesmo trabalho de uma conferência real quando não há conta, para o tempo de resposta não denunciar o e-mail.
export async function gastarSenha(senha: string) {
  await derivar(senha, salAusente);
}

export async function confereSenha(senha: string, guardada: string): Promise<boolean> {
  const [sal, hash] = guardada.split(".");
  if (!sal || !hash) return false;
  const calculado = await derivar(senha, Buffer.from(sal, "base64"));
  if (!calculado) return false;
  const alvo = Buffer.from(hash, "base64");
  // timingSafeEqual lança com tamanhos diferentes, daí a checagem antes.
  if (calculado.length !== alvo.length) return false;
  return timingSafeEqual(calculado, alvo);
}
