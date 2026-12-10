import { normalizarTex } from "../leitura/markdown";
import { formaValida, type IdForma } from "../voz/formas";
import type { Linha, Sessao } from "./types";

export const TETO_DESTAQUE = 32;

const SOBRESCRITO: Record<string, string> = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
  "+": "⁺", "-": "⁻", "−": "⁻", "(": "⁽", ")": "⁾", n: "ⁿ", i: "ⁱ", x: "ˣ",
};

function sobrescrito(texto: string): string | null {
  let saida = "";
  for (const letra of texto) {
    const alta = SOBRESCRITO[letra];
    if (!alta) return null;
    saida += alta;
  }
  return saida;
}

function lado(texto: string): string {
  const limpo = texto.trim();
  return /^[\p{L}\p{N}.,√²³]+$/u.test(limpo) || /^\(.*\)$/.test(limpo) ? limpo : `(${limpo})`;
}

export function limparDestaque(bruto: string): string {
  return normalizarTex(bruto)
    .replace(/\[\/?[a-z]+\]/gi, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/\\(?:d|t)?frac\{([^{}]{1,24})\}\{([^{}]{1,24})\}/g, (_inteiro, cima: string, baixo: string) => `${lado(cima)}/${lado(baixo)}`)
    .replace(/\{\{([^{}]{1,24})\}\/\{([^{}]{1,24})\}\}/g, (_inteiro, cima: string, baixo: string) => `${lado(cima)}/${lado(baixo)}`)
    .replace(/\^(?:\{([^{}]{1,8})\}|\(([^()]{1,8})\)|([+\-−]?[0-9]+|[nix]))/g, (inteiro, chave?: string, grupo?: string, solto?: string) => {
      const expoente = chave ?? (grupo === undefined ? solto : /^[+\-−]?\w+$/.test(grupo) ? grupo : `(${grupo})`) ?? "";
      return sobrescrito(expoente.replace(/\s+/g, "")) ?? inteiro;
    })
    .replace(/(?<=\s)-(?=\s)/g, "−")
    .replace(/\s+/g, " ")
    .replace(/^["'“”‘’«»\s]+|["'“”‘’«»\s.,;:!]+$/g, "")
    .trim();
}

function cabe(texto: string): boolean {
  if (!texto || [...texto].length > TETO_DESTAQUE) return false;
  if (/[?]|\.\s|https?:|www\./i.test(texto)) return false;
  const palavras = texto.match(/\p{L}{3,}/gu) ?? [];
  return palavras.length <= 4;
}

export function destaqueDaVoz(bruto: unknown, explicacao = "", semNegrito = false): string {
  const escolhido = typeof bruto === "string" ? limparDestaque(bruto) : "";
  if (cabe(escolhido)) return escolhido;
  if (semNegrito) return "";
  const negrito = /\*\*([^*\n]{2,40})\*\*/.exec(explicacao)?.[1];
  const termo = negrito ? limparDestaque(negrito) : "";
  return cabe(termo) && (termo.match(/\p{L}{3,}/gu)?.length ?? 0) <= 3 ? termo : "";
}

const CONTA = /[\d=+×÷−±√¹²³⁰-⁹₀-₉πΔ<>≤≥≠·/→]/u;

export function ehConta(texto: string): boolean {
  return CONTA.test(texto);
}

const JANELA_FORMA = 6;
const TETO_NA_JANELA = 2;

const PEDE_FORMA = /\b(?:desenh\w*|ilustr\w*|formato de|mostr(?:a|e|ar)(?: (?:pra|para) mim)? (?:a forma|o formato|o desenho))\b/;

function semAcento(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function pedeForma(aluno: string): boolean {
  return PEDE_FORMA.test(semAcento(aluno));
}

function respostasDoTutor(recentes: Linha[]): Linha[] {
  return recentes.filter((linha) => linha.role === "tutor").slice(-JANELA_FORMA);
}

export function formaLiberada(sessao: Pick<Sessao, "figuras" | "recent">, aluno: string): boolean {
  if (sessao.figuras === false) return false;
  const tutor = respostasDoTutor(sessao.recent);
  if (tutor.filter((linha) => linha.forma).length >= TETO_NA_JANELA) return false;
  return !tutor[tutor.length - 1]?.forma || pedeForma(aluno);
}

export function formaDaVoz(bruto: unknown, sessao: Pick<Sessao, "figuras" | "recent">, aluno: string): IdForma | null {
  const id = formaValida(bruto);
  if (!id || !formaLiberada(sessao, aluno)) return null;
  return respostasDoTutor(sessao.recent).some((linha) => linha.forma === id) ? null : id;
}
