// Validação de URL externa. As funções de "público" barram SSRF: o servidor não busca endereço interno.
import { isIP } from "node:net";
import { lookup } from "node:dns/promises";

// Só http(s), sem usuário e senha embutidos na URL.
export function urlHttp(valor: string): string | null {
  try {
    const url = new URL(valor);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function ipPrivado(ip: string): boolean {
  const valor = ip.toLowerCase().replace(/^::ffff:/, "");
  const versao = isIP(valor);
  if (versao === 6) {
    // Loopback, unique-local (fc00::/7), link-local (fe80::/10) e o endereço vazio.
    return (
      valor === "::1" ||
      valor === "::" ||
      /^f[cd][0-9a-f]{2}:/.test(valor) ||
      /^fe[89ab][0-9a-f]:/.test(valor)
    );
  }
  if (versao !== 4) return false;
  const partes = valor.split(".").map(Number);
  // IPv4 que não dá para ler conta como privado.
  if (partes.length !== 4 || partes.some((parte) => Number.isNaN(parte))) return true;
  const [a, b] = partes;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  // 100.64.0.0/10: CGNAT.
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

// Checagem só pelo texto da URL. Antes de buscar, confirme com hostPublico, que resolve o DNS.
export function urlHttpsPublica(valor: string): URL | null {
  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return null;
  if (isIP(host) && ipPrivado(host)) return null;
  return url;
}

// Todos os endereços do DNS precisam ser públicos; erro de DNS conta como não público.
export async function hostPublico(url: URL): Promise<boolean> {
  if (isIP(url.hostname)) return !ipPrivado(url.hostname);
  try {
    const registros = await lookup(url.hostname, { all: true, verbatim: true });
    return registros.length > 0 && registros.every((registro) => !ipPrivado(registro.address));
  } catch {
    return false;
  }
}
