import { semMarcasDeCor, semRespostaDePratica } from "@/lib/leitura/markdown";
import { falaComTeto } from "@/lib/voz/fala";

function fimDoObjeto(texto: string, inicio: number): number {
  let nivel = 0;
  let dentro = false;
  let escape = false;
  for (let i = inicio; i < texto.length; i += 1) {
    const c = texto[i];
    if (dentro) {
      if (escape) escape = false;
      else if (c === "\\") escape = true;
      else if (c === '"') dentro = false;
      continue;
    }
    if (c === '"') dentro = true;
    else if (c === "{" || c === "[") nivel += 1;
    else if (c === "}" || c === "]") {
      nivel -= 1;
      if (nivel === 0) return i;
    }
  }
  return -1;
}

function consertarJson(trecho: string): string {
  let saida = "";
  let dentro = false;
  let escape = false;
  for (const c of trecho) {
    if (dentro) {
      if (escape) escape = false;
      else if (c === "\\") escape = true;
      else if (c === '"') dentro = false;
      else if (c === "\n") { saida += "\\n"; continue; }
      else if (c === "\r") continue;
      else if (c === "\t") { saida += "\\t"; continue; }
      saida += c;
      continue;
    }
    if (c === '"') dentro = true;
    if (c === "}" || c === "]") saida = saida.replace(/,\s*$/, "");
    saida += c;
  }
  return saida;
}

function objetoDe(trecho: string): unknown {
  for (const candidato of [trecho, consertarJson(trecho)]) {
    try {
      const valor: unknown = JSON.parse(candidato);
      if (valor && typeof valor === "object" && !Array.isArray(valor)) return valor;
    } catch {
    }
  }
  return undefined;
}

export function lerJson(bruto: string): unknown {
  const semRaciocinio = bruto.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const externa = /^```[a-zA-Z]*[ \t]*\n?([\s\S]*?)\n?[ \t]*```$/.exec(semRaciocinio);
  const semCerca = (externa ? externa[1]! : semRaciocinio).trim();
  const primeira = semCerca.indexOf("{");
  if (primeira < 0 || semCerca.lastIndexOf("}") < primeira) {
    throw new Error(`json: sem objeto em "${semCerca.slice(0, 120)}"`);
  }
  let inicio = primeira;
  for (let tentativa = 0; inicio >= 0 && tentativa < 6; tentativa += 1) {
    const fim = fimDoObjeto(semCerca, inicio);
    if (fim > inicio) {
      const valor = objetoDe(semCerca.slice(inicio, fim + 1));
      if (valor !== undefined) return valor;
    }
    inicio = semCerca.indexOf("{", inicio + 1);
  }
  const trecho = semCerca.slice(primeira, semCerca.lastIndexOf("}") + 1);
  const valor = objetoDe(trecho);
  if (valor !== undefined) return valor;
  throw new Error(`json: inválido em "${trecho.slice(0, 120)}"`);
}

export function paraFala(texto: string): string {
  const falado = semMarcasDeCor(semRespostaDePratica(texto))
    .replace(/```\s*desenho[\s\S]*?(?:```|$)/gi, "")
    .replace(/<svg[\s\S]*?(?:<\/svg>|$)/gi, "")
    .replace(/^\s*```[^\n]*$/gm, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\{\{([^{}\n]+)\}+\/\{([^{}\n]+)\}\}/g, "$1 dividido por $2")
    .replace(/\^2\b/g, " ao quadrado")
    .replace(/\^3\b/g, " ao cubo")
    .replace(/\^(-?\d+)\b/g, " elevado a $1");
  const frases = falado
    .split(/\n+/)
    .map((linha) => linha.replace(/^\s*(?:[-*]|\d+[.)])\s+/, "").replace(/[*_`#{}]/g, "").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((linha) => (/[.!?…:]$/.test(linha) ? linha : `${linha}.`));
  return falaComTeto(frases.join(" "), 600);
}

const LETRAS = ["A", "B", "C", "D"];

export function opcoesLimpas(opcoes: { key: string; label: string }[]) {
  return opcoes
    .map((opcao, indice) => ({
      key: LETRAS[indice] ?? "",
      label: opcao.label.trim().slice(0, 160),
    }))
    .filter((opcao) => opcao.key && opcao.label)
    .slice(0, 4);
}
