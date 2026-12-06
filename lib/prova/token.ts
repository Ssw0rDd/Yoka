import { createHash, randomBytes } from "node:crypto";

export function novoTokenProva(): { token: string; hash: string } {
  const token = randomBytes(24).toString("base64url");
  return { token, hash: hashDoToken(token) };
}

export function hashDoToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function tokenLimpo(bruto: string): string | null {
  const token = bruto.trim();
  if (token.length < 16 || token.length > 64) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(token)) return null;
  return token;
}
