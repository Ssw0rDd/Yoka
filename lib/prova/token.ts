import { createHash, randomBytes } from "node:crypto";

// O token vai na URL e só o hash SHA-256 fica gravado; vazar o arquivo não abre as provas.
export function novoTokenProva(): { token: string; hash: string } {
  const token = randomBytes(24).toString("base64url");
  return { token, hash: hashDoToken(token) };
}

export function hashDoToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// novoTokenProva gera 32 caracteres base64url; aqui só se barra o que claramente não é token.
export function tokenLimpo(bruto: string): string | null {
  const token = bruto.trim();
  if (token.length < 16 || token.length > 64) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(token)) return null;
  return token;
}
