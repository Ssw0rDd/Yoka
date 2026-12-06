const ANOTACAO = /[([（【][^()[\]（）【】]{1,48}[)\]）】]|\*[^*\n]{1,32}\*|[♪♫]+/gu;

export function semRuido(texto: string): string {
  const limpo = texto.replace(ANOTACAO, " ").replace(/\s+/g, " ").trim();
  return /[\p{L}\p{N}]/u.test(limpo) ? limpo.replace(/^[\s,.;:!?…-]+/u, "") : "";
}
