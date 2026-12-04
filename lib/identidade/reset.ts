import { createHash, randomBytes } from "node:crypto";
import { tokenResetValido } from "./reset-formato";

export { AVISO_RESET, tokenResetValido } from "./reset-formato";

// Bate com o "30 minutos" do texto do e-mail; mudar um exige mudar o outro.
export const PRAZO_RESET_MS = 30 * 60 * 1000;

// Só o hash do token vai para o arquivo; o token em claro existe apenas no link enviado.
export function hashDoToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function novoTokenReset() {
  return randomBytes(32).toString("base64url");
}

// Origem do link vem da configuração, não do Host do pedido, para ninguém forjar o domínio do e-mail.
// Em produção só aceita https; fora dela, http também serve.
export function origemPublicaDoReset(configurada: string | undefined, producao: boolean): string | null {
  if (!configurada?.trim()) return null;
  try {
    const url = new URL(configurada);
    if (url.username || url.password) return null;
    if (url.protocol !== "https:" && (producao || url.protocol !== "http:")) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function urlDoReset(origem: string, token: string) {
  if (!tokenResetValido(token)) return null;
  let base: URL;
  try {
    base = new URL(origem);
  } catch {
    return null;
  }
  if (base.protocol !== "http:" && base.protocol !== "https:") return null;
  if (base.username || base.password) return null;
  return `${base.origin}/entrar/senha?t=${encodeURIComponent(token)}`;
}

export function cartaDoReset(url: string) {
  return {
    assunto: "Trocar senha no Yoka",
    texto: [
      "Alguém pediu para trocar a senha desta conta.",
      "Abra o link abaixo em até 30 minutos. Ele só troca a senha. Não entra na conta sozinho.",
      url,
      "",
      "Se não foi você, ignore este recado.",
    ].join("\n"),
  };
}

// Primeiro IP do x-forwarded-for, que é o do cliente atrás do proxy; "0" quando não há nenhum.
export function ipDoPedido(req: Request) {
  const encaminhado = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (encaminhado || req.headers.get("x-real-ip") || "0").slice(0, 80);
}
