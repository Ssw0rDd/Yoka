import { normalizarTex } from "../leitura/markdown";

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

export function destaqueDaVoz(bruto: unknown, explicacao = ""): string {
  const escolhido = typeof bruto === "string" ? limparDestaque(bruto) : "";
  if (cabe(escolhido)) return escolhido;
  const negrito = /\*\*([^*\n]{2,40})\*\*/.exec(explicacao)?.[1];
  const termo = negrito ? limparDestaque(negrito) : "";
  return cabe(termo) && (termo.match(/\p{L}{3,}/gu)?.length ?? 0) <= 3 ? termo : "";
}
