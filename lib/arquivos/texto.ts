export const TETO_ARQUIVO_BYTES = 10 * 1024 * 1024;
export const TETO_TEXTO_ARQUIVO = 24_000;
export const TETO_NOME_ARQUIVO = 120;
export const TETO_PAGINAS = 5_000;

export const TIPOS_ARQUIVO = ["pdf", "docx", "texto", "markdown", "csv", "json", "latex", "codigo"] as const;
export type TipoArquivo = (typeof TIPOS_ARQUIVO)[number];

export type ArquivoLido = {
  nome: string;
  tipo: TipoArquivo;
  paginas?: number;
  caracteres: number;
  cortado: boolean;
  texto: string;
};

export class ErroArquivo extends Error {}

const EXTENSOES: Record<string, TipoArquivo> = {
  pdf: "pdf",
  docx: "docx",
  txt: "texto",
  md: "markdown",
  markdown: "markdown",
  csv: "csv",
  json: "json",
  tex: "latex",
};
const CODIGO = new Set(["py", "js", "mjs", "cjs", "jsx", "ts", "tsx", "java", "c", "h", "cpp", "cc", "hpp", "html", "htm", "css"]);

export function tipoPeloNome(nome: string): TipoArquivo | null {
  const extensao = /\.([A-Za-z0-9]{1,10})$/.exec(nome.trim())?.[1]?.toLowerCase() ?? "";
  if (!extensao) return null;
  return EXTENSOES[extensao] ?? (CODIGO.has(extensao) ? "codigo" : null);
}

export const ROTULO_TIPO: Record<TipoArquivo, string> = {
  pdf: "PDF",
  docx: "DOCX",
  texto: "Texto",
  markdown: "Markdown",
  csv: "CSV",
  json: "JSON",
  latex: "LaTeX",
  codigo: "Código",
};

const numero = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

export function tamanhoDoArquivo(arquivo: Pick<ArquivoLido, "paginas" | "caracteres">): string {
  if (arquivo.paginas) return `${arquivo.paginas} ${arquivo.paginas === 1 ? "página" : "páginas"}`;
  if (arquivo.caracteres >= 1000) return `${numero.format(arquivo.caracteres / 1000)} mil caracteres`;
  return `${arquivo.caracteres} ${arquivo.caracteres === 1 ? "caractere" : "caracteres"}`;
}

const CONTROLE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;
const SURROGATE_SOLTO = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;

export function normalizarTextoArquivo(texto: string): string {
  return texto
    .replace(/\r\n?/g, "\n")
    .replace(CONTROLE, "")
    .replace(SURROGATE_SOLTO, "")
    .replace(/(?<![ \t\u00a0])[ \t\u00a0]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^(?:[ \t]*\n)+/, "")
    .trimEnd();
}

export function cortarTexto(texto: string, teto = TETO_TEXTO_ARQUIVO): { texto: string; cortado: boolean } {
  if (texto.length <= teto) return { texto, cortado: false };
  let corte = teto;
  const ultimo = texto.charCodeAt(corte - 1);
  if (ultimo >= 0xd800 && ultimo <= 0xdbff) corte -= 1;
  const parte = texto.slice(0, corte);
  const quebra = parte.lastIndexOf("\n");
  const espaco = parte.lastIndexOf(" ");
  const fim = quebra >= corte * 0.8 ? quebra : espaco >= corte * 0.8 ? espaco : corte;
  return { texto: parte.slice(0, fim).trimEnd(), cortado: true };
}

export function juntarPaginas(paginas: readonly string[], teto = TETO_TEXTO_ARQUIVO, total = paginas.length): { texto: string; lidas: number; cortado: boolean } {
  let texto = "";
  let lidas = 0;
  for (let indice = 0; indice < paginas.length; indice += 1) {
    const limpo = normalizarTextoArquivo(paginas[indice] ?? "");
    if (!limpo) {
      lidas = indice + 1;
      continue;
    }
    const bloco = `--- página ${indice + 1} ---\n${limpo}`;
    const junto = texto ? `${texto}\n\n${bloco}` : bloco;
    if (junto.length > teto) {
      if (texto) return { texto, lidas, cortado: true };
      return { texto: cortarTexto(bloco, teto).texto, lidas: 0, cortado: true };
    }
    texto = junto;
    lidas = indice + 1;
  }
  return { texto, lidas, cortado: lidas < total };
}

export function arquivoLimpo(bruto: ArquivoLido): ArquivoLido | null {
  const { texto, cortado } = cortarTexto(normalizarTextoArquivo(bruto.texto));
  if (!/[\p{L}\p{N}]/u.test(texto)) return null;
  return {
    nome: nomeDeArquivo(bruto.nome),
    tipo: bruto.tipo,
    ...(bruto.tipo === "pdf" && bruto.paginas ? { paginas: bruto.paginas } : {}),
    caracteres: texto.length,
    cortado: bruto.cortado || cortado,
    texto,
  };
}

export function nomeDeArquivo(bruto: string): string {
  const nome = (bruto.split(/[\\/]/).pop() ?? "")
    .replace(CONTROLE, "")
    .replace(SURROGATE_SOLTO, "")
    .replace(/[​-‏‪-‮⁠-⁤﻿]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!nome) return "arquivo";
  if (nome.length <= TETO_NOME_ARQUIVO) return nome;
  const extensao = /\.[A-Za-z0-9]{1,10}$/.exec(nome)?.[0] ?? "";
  return `${nome.slice(0, TETO_NOME_ARQUIVO - extensao.length - 1).trimEnd()}…${extensao}`;
}
