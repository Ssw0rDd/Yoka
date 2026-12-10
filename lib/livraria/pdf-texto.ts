import { TETO_PAGINAS } from "./tipos";

export class PdfInvalido extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "PdfInvalido";
  }
}

export function pareceUmPdf(bytes: Uint8Array): boolean {
  const inicio = Buffer.from(bytes.subarray(0, 1024)).toString("latin1");
  return inicio.includes("%PDF-");
}

const TETO_PAGINA = 20_000;

export async function textoDasPaginas(bytes: Uint8Array, sinal?: AbortSignal): Promise<string[]> {
  if (!pareceUmPdf(bytes)) throw new PdfInvalido("O arquivo não é um PDF.");
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const tarefa = getDocument({ data: new Uint8Array(bytes), disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  let documento;
  try {
    documento = await tarefa.promise;
  } catch {
    throw new PdfInvalido("Não consegui abrir o PDF (protegido por senha ou corrompido).");
  }
  try {
    if (documento.numPages > TETO_PAGINAS) throw new PdfInvalido(`O PDF tem ${documento.numPages} páginas; o teto é ${TETO_PAGINAS}.`);
    const paginas: string[] = [];
    for (let numero = 1; numero <= documento.numPages; numero += 1) {
      if (sinal?.aborted) throw new PdfInvalido("Parado.");
      const pagina = await documento.getPage(numero);
      const conteudo = await pagina.getTextContent();
      let texto = "";
      for (const item of conteudo.items) {
        if (!("str" in item)) continue;
        texto += item.str;
        if (item.hasEOL) texto += "\n";
      }
      const limpo = texto.replace(/\u0000/g, "").replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F]/g, " ");
      paginas.push(limpo.replace(/[ \t]+\n/g, "\n").slice(0, TETO_PAGINA));
      pagina.cleanup();
    }
    return paginas;
  } finally {
    await tarefa.destroy().catch(() => {});
  }
}

export function semTexto(paginas: readonly string[]): boolean {
  if (!paginas.length) return true;
  const total = paginas.reduce((soma, pagina) => soma + pagina.replace(/\s+/g, "").length, 0);
  return total / paginas.length < 80;
}
