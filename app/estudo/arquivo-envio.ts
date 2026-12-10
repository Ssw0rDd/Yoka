import type { PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";
import { textoDoDocx } from "@/lib/arquivos/docx";
import {
  ErroArquivo,
  TETO_ARQUIVO_BYTES,
  TETO_PAGINAS,
  TETO_TEXTO_ARQUIVO,
  cortarTexto,
  juntarPaginas,
  nomeDeArquivo,
  normalizarTextoArquivo,
  tipoPeloNome,
  type ArquivoLido,
  type TipoArquivo,
} from "@/lib/arquivos/texto";
import { ErroImagem, prepararImagem, type ImagemAnexada } from "./imagem-envio";

export { ErroArquivo };

export type AnexoPreparado =
  | { tipo: "arquivo"; arquivo: ArquivoLido; aviso: string }
  | { tipo: "imagem"; imagem: ImagemAnexada; aviso: string };

export const ACEITA_ANEXO = "image/*,.heic,.heif,.pdf,.docx,.txt,.md,.csv,.json,.tex,.py,.js,.ts,.java,.c,.cpp,.h,.html,.css";

const NAO_LE = "Esse tipo de arquivo não dá para ler aqui. Mande PDF, DOCX, texto (.txt, .md, .csv, .json, .tex), código ou imagem.";
const AVISO_ESCANEADO = "Esse PDF é imagem: mandei a primeira página como foto.";
const PAGINAS_ATE_FOTO = 10;
const LEITURA_TEXTO = TETO_TEXTO_ARQUIVO * 4;

const IMAGEM_PELO_NOME = /\.(jpe?g|png|webp|gif|bmp|avif|hei[cf])$/i;
const TIPO_PELO_MIME: Record<string, TipoArquivo> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "texto",
  "text/markdown": "markdown",
  "text/csv": "csv",
  "application/json": "json",
};

export function ehImagem(arquivo: File): boolean {
  return arquivo.type.startsWith("image/") || IMAGEM_PELO_NOME.test(arquivo.name);
}

export function tipoDoArquivo(arquivo: File): TipoArquivo | null {
  return tipoPeloNome(arquivo.name) ?? TIPO_PELO_MIME[arquivo.type.split(";")[0]?.trim() ?? ""] ?? null;
}

export function primeiroArquivo(arquivos: FileList | readonly File[] | null | undefined): File | null {
  return arquivos ? (Array.from(arquivos)[0] ?? null) : null;
}

const temTexto = (texto: string) => /[\p{L}\p{N}]/u.test(texto);
const mil = (caracteres: number) => Math.max(1, Math.round(caracteres / 1000));
const avisoDeCaracteres = (caracteres: number) => `Li os primeiros ${mil(caracteres)} mil caracteres; o resto passa do limite de leitura.`;

export async function prepararAnexo(arquivo: File): Promise<AnexoPreparado> {
  if (ehImagem(arquivo)) return { tipo: "imagem", imagem: await prepararImagem(arquivo), aviso: "" };
  const tipo = tipoDoArquivo(arquivo);
  if (!tipo) throw new ErroArquivo(NAO_LE);
  if (arquivo.size > TETO_ARQUIVO_BYTES) throw new ErroArquivo("Esse arquivo passa de 10 MB. Mande só a parte que interessa.");
  const nome = nomeDeArquivo(arquivo.name);
  if (tipo === "pdf") return lerPdf(arquivo, nome);
  const bruto = tipo === "docx" ? await textoDoDocx(await bytesDe(arquivo)) : await textoPuro(arquivo);
  const { texto, cortado } = cortarTexto(normalizarTextoArquivo(bruto.texto));
  if (!temTexto(texto)) throw new ErroArquivo("Esse arquivo veio sem texto.");
  const final = cortado || bruto.incompleto;
  return {
    tipo: "arquivo",
    arquivo: { nome, tipo, caracteres: texto.length, cortado: final, texto },
    aviso: final ? avisoDeCaracteres(texto.length) : "",
  };
}

async function bytesDe(arquivo: Blob): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await arquivo.arrayBuffer());
}

async function textoPuro(arquivo: File): Promise<{ texto: string; incompleto: boolean }> {
  const bytes = await bytesDe(arquivo.slice(0, LEITURA_TEXTO));
  const incompleto = arquivo.size > bytes.length;
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { texto: new TextDecoder("utf-16le").decode(bytes), incompleto };
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { texto: new TextDecoder("utf-16be").decode(bytes), incompleto };
  if (bytes.subarray(0, 4096).includes(0)) throw new ErroArquivo("Esse arquivo não parece texto. Mande PDF, DOCX ou texto puro.");
  try {
    return { texto: new TextDecoder("utf-8", { fatal: true }).decode(bytes, { stream: true }), incompleto };
  } catch {
    return { texto: new TextDecoder("windows-1252").decode(bytes), incompleto };
  }
}

async function lerPdf(arquivo: File, nome: string): Promise<AnexoPreparado> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) pdfjs.GlobalWorkerOptions.workerSrc = `/livraria/pdf.worker.mjs?v=${pdfjs.version}`;
  const apoio = (pasta: string) => new URL(`/livraria/pdfjs/${pdfjs.version}/${pasta}/`, window.location.origin).href;
  const tarefa = pdfjs.getDocument({
    data: await bytesDe(arquivo),
    verbosity: 0,
    wasmUrl: apoio("wasm"),
    standardFontDataUrl: apoio("standard_fonts"),
    cMapUrl: apoio("cmaps"),
    cMapPacked: true,
    iccUrl: apoio("iccs"),
  });
  try {
    let documento: PDFDocumentProxy;
    try {
      documento = await tarefa.promise;
    } catch (falha) {
      if (falha instanceof Error && falha.name === "PasswordException") throw new ErroArquivo("Esse PDF tem senha. Tire a senha e mande de novo.");
      throw new ErroArquivo("Não consegui abrir esse PDF. Ele pode estar estragado; tente exportar de novo.");
    }
    const total = documento.numPages;
    const paginas: string[] = [];
    let lido = 0;
    for (let numero = 1; numero <= Math.min(total, TETO_PAGINAS) && lido <= TETO_TEXTO_ARQUIVO; numero += 1) {
      const pagina = await documento.getPage(numero);
      const conteudo = await pagina.getTextContent();
      const texto = conteudo.items.map((item) => ("str" in item ? `${item.str}${item.hasEOL ? "\n" : ""}` : "")).join("");
      pagina.cleanup();
      paginas.push(texto);
      lido += texto.length;
      if (numero === PAGINAS_ATE_FOTO && !paginas.some(temTexto)) break;
    }
    const juntas = juntarPaginas(paginas, TETO_TEXTO_ARQUIVO, total);
    if (!temTexto(juntas.texto)) {
      return { tipo: "imagem", imagem: await primeiraPaginaComoFoto(documento), aviso: AVISO_ESCANEADO };
    }
    const aviso = !juntas.cortado
      ? ""
      : juntas.lidas > 1
        ? `Li as primeiras ${juntas.lidas} de ${total} páginas; o resto passa do limite de leitura.`
        : juntas.lidas === 1
          ? `Li só a primeira das ${total} páginas; o resto passa do limite de leitura.`
          : avisoDeCaracteres(juntas.texto.length);
    return {
      tipo: "arquivo",
      arquivo: { nome, tipo: "pdf", paginas: Math.min(total, TETO_PAGINAS), caracteres: juntas.texto.length, cortado: juntas.cortado, texto: juntas.texto },
      aviso,
    };
  } finally {
    void tarefa.destroy();
  }
}

async function primeiraPaginaComoFoto(documento: PDFDocumentProxy): Promise<ImagemAnexada> {
  const pagina = await documento.getPage(1);
  const base = pagina.getViewport({ scale: 1 });
  const viewport = pagina.getViewport({ scale: Math.min(3, 2000 / Math.max(base.width, base.height, 1)) });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  try {
    await pagina.render({ canvas, viewport }).promise;
    const foto = await new Promise<Blob | null>((resolver) => canvas.toBlob(resolver, "image/png"));
    if (!foto) throw new ErroArquivo("Não consegui transformar esse PDF em foto. Mande um print da página.");
    return await prepararImagem(foto);
  } catch (falha) {
    if (falha instanceof ErroArquivo || falha instanceof ErroImagem) throw falha;
    throw new ErroArquivo("Não consegui transformar esse PDF em foto. Mande um print da página.");
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    pagina.cleanup();
  }
}
