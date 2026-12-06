import { avaliar } from "./conta";

const TETO = 200;
const ARTIGOS = /^(?:o|a|os|as|um|uma)\s+/;
const LETRAS_DE_UNIDADE = /[a-zµ°º²³/]+$/;

function texto(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[“”"'`]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!;]+$/, "")
    .trim();
}

function semIgual(valor: string): string {
  const partes = valor.split("=");
  const fim = partes.at(-1)!.trim();
  return fim || valor.trim();
}

function semChaves(valor: string): string {
  const conjunto = /^\{([\s\S]*)\}$/.exec(valor.trim());
  return (conjunto ? conjunto[1]! : valor).trim();
}

type Numero = { valor: number; unidade: string };

function numero(bruto: string): Numero | null {
  const limpo = semChaves(semIgual(bruto));
  if (!limpo || !/\d|pi|π|√/.test(limpo)) return null;
  const direto = avaliar(limpo);
  if (direto.ok) return { valor: direto.valor, unidade: "" };
  const minusculo = texto(limpo);
  const palavras = minusculo.split(" ");
  for (let corte = palavras.length - 1; corte >= 1; corte -= 1) {
    const conta = avaliar(palavras.slice(0, corte).join(" "));
    if (conta.ok) return { valor: conta.valor, unidade: palavras.slice(corte).join("") };
  }
  const unidade = LETRAS_DE_UNIDADE.exec(minusculo)?.[0] ?? "";
  if (!unidade || unidade === minusculo) return null;
  const conta = avaliar(minusculo.slice(0, -unidade.length));
  return conta.ok ? { valor: conta.valor, unidade } : null;
}

function perto(a: number, b: number): boolean {
  const diferenca = Math.abs(a - b);
  return diferenca <= 1e-9 || diferenca <= 1e-6 * Math.max(Math.abs(a), Math.abs(b));
}

function igualUm(dada: string, esperada: string): boolean {
  const a = texto(dada);
  const b = texto(esperada);
  if (!a || !b) return false;
  if (a === b || a.replace(ARTIGOS, "") === b.replace(ARTIGOS, "")) return true;
  const semIgualA = texto(semChaves(semIgual(dada)));
  const semIgualB = texto(semChaves(semIgual(esperada)));
  if (semIgualA && semIgualA === semIgualB) return true;
  const x = numero(dada);
  const y = numero(esperada);
  if (!x || !y) return false;
  if (x.unidade && y.unidade && !x.unidade.startsWith(y.unidade) && !y.unidade.startsWith(x.unidade)) return false;
  return perto(x.valor, y.valor);
}

function itens(valor: string): string[] {
  return semChaves(valor.trim().replace(/^[^=]{0,12}=\s*(?=\{)/, ""))
    .split(/\s*;\s*|,\s+|\s+(?:e|ou)\s+/i)
    .map((item) => item.trim())
    .filter(Boolean);
}

function igualConjunto(dada: string, esperada: string): boolean {
  const esperados = itens(esperada);
  const dados = itens(dada);
  if (esperados.length < 2 || dados.length !== esperados.length) return false;
  const livres = [...esperados];
  for (const item of dados) {
    const indice = livres.findIndex((alvo) => igualUm(item, alvo));
    if (indice < 0) return false;
    livres.splice(indice, 1);
  }
  return true;
}

function confereUma(dada: string, esperada: string): boolean {
  if (esperada.includes(";")) return igualConjunto(dada, esperada);
  return igualUm(dada, esperada);
}

export function confereResposta(dada: string, esperada: string): boolean {
  if (typeof dada !== "string" || typeof esperada !== "string") return false;
  const resposta = dada.slice(0, TETO).trim();
  if (!resposta) return false;
  return esperada
    .split("|")
    .map((alternativa) => alternativa.trim())
    .filter(Boolean)
    .some((alternativa) => confereUma(resposta, alternativa));
}
