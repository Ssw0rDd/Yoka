import { dadoNeutro } from "@/lib/tutor/guarda";
import type { Linha } from "@/lib/tutor/types";
import { ROTULO_TIPO, TETO_TEXTO_ARQUIVO, cortarTexto, tamanhoDoArquivo, type ArquivoLido } from "./texto";

export const RECENTES_COM_ARQUIVO = 6;
const TRECHO = 600;

export function resumoDoArquivo(arquivo: Pick<ArquivoLido, "nome" | "tipo" | "paginas" | "caracteres" | "cortado">): string {
  return `«${arquivo.nome}», ${ROTULO_TIPO[arquivo.tipo]}, ${tamanhoDoArquivo(arquivo)}${arquivo.cortado ? ", lido em parte" : ""}`;
}

export function falaComArquivo(texto: string, arquivo: Pick<ArquivoLido, "nome" | "tipo" | "paginas" | "caracteres" | "cortado">): string {
  const pedido = texto.trim() || "Me ajuda com o que está neste arquivo.";
  return `${pedido}\n\n[Arquivo anexado: ${resumoDoArquivo(arquivo)}]`;
}

export function blocoDoArquivo(arquivo: ArquivoLido, inteiro: boolean): string {
  const nome = dadoNeutro(arquivo.nome).replace(/"/g, "'");
  const atributos = [
    `nome="${nome}"`,
    `tipo="${ROTULO_TIPO[arquivo.tipo]}"`,
    arquivo.paginas ? `paginas="${arquivo.paginas}"` : "",
    arquivo.cortado ? 'cortado="sim"' : "",
    inteiro ? "" : 'trecho="sim"',
  ].filter(Boolean).join(" ");
  const trecho = inteiro ? null : cortarTexto(arquivo.texto, TRECHO);
  const texto = trecho ? `${trecho.texto}${trecho.cortado ? "…" : ""}` : arquivo.texto;
  return `<arquivo ${atributos}>\n${dadoNeutro(texto)}\n</arquivo>`;
}

export function arquivosNoPedido(recentes: readonly Linha[], atual?: ArquivoLido): string {
  let resta = TETO_TEXTO_ARQUIVO - (atual?.texto.length ?? 0);
  const blocos: string[] = [];
  for (let indice = recentes.length - 1; indice >= 0; indice -= 1) {
    const arquivo = recentes[indice]?.arquivo;
    if (!arquivo) continue;
    const inteiro = indice >= recentes.length - RECENTES_COM_ARQUIVO && arquivo.texto.length <= resta;
    if (inteiro) resta -= arquivo.texto.length;
    blocos.unshift(blocoDoArquivo(arquivo, inteiro));
  }
  if (atual) blocos.push(blocoDoArquivo(atual, true));
  return blocos.length ? `${blocos.join("\n")}\n` : "";
}

const GUARDA_INTEIRO = RECENTES_COM_ARQUIVO * 2;

export function enxugarArquivos<M extends { arquivo?: { texto?: string } }>(mensagens: M[]): M[] {
  const limite = mensagens.length - GUARDA_INTEIRO;
  return mensagens.map((mensagem, indice) => {
    const arquivo = mensagem.arquivo;
    const texto = arquivo?.texto ?? "";
    if (indice >= limite || !arquivo || texto.length <= TRECHO + 1) return mensagem;
    let fim = TRECHO + 1;
    const ultimo = texto.charCodeAt(fim - 1);
    if (ultimo >= 0xd800 && ultimo <= 0xdbff) fim += 1;
    return { ...mensagem, arquivo: { ...arquivo, texto: texto.slice(0, fim) } };
  });
}
