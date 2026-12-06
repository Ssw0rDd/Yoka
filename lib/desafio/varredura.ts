import { estourou, permitir } from "@/lib/limite";

const TETO_ERROS = 20;
const JANELA_MS = 10 * 60_000;

export function varrendoCodigos(ip: string) {
  return estourou(`desafio-codigo-errado-${ip}`, TETO_ERROS, JANELA_MS);
}

export function anotarCodigoErrado(ip: string) {
  permitir(`desafio-codigo-errado-${ip}`, TETO_ERROS, JANELA_MS);
}
