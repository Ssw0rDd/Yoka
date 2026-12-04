import { estourou, permitir } from "@/lib/limite";

// Quem varre códigos de sala erra muito; quem tem o código certo nunca erra.
// Só os erros contam, e passado o teto o IP é barrado até nos códigos que existem,
// para a resposta não continuar dizendo quais salas existem.
const TETO_ERROS = 20;
const JANELA_MS = 10 * 60_000;

export function varrendoCodigos(ip: string) {
  return estourou(`desafio-codigo-errado-${ip}`, TETO_ERROS, JANELA_MS);
}

export function anotarCodigoErrado(ip: string) {
  permitir(`desafio-codigo-errado-${ip}`, TETO_ERROS, JANELA_MS);
}
