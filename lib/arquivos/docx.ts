import { ErroArquivo } from "./texto";

const TETO_XML = 8 * 1024 * 1024;
const NAO_ABRIU = "Esse DOCX não abriu. Salve de novo no Word ou mande em PDF.";

const u16 = (bytes: Uint8Array, i: number) => bytes[i]! | (bytes[i + 1]! << 8);
const u32 = (bytes: Uint8Array, i: number) => (bytes[i]! | (bytes[i + 1]! << 8) | (bytes[i + 2]! << 16) | (bytes[i + 3]! << 24)) >>> 0;

function fimDoDiretorio(bytes: Uint8Array): number {
  for (let i = bytes.length - 22; i >= 0 && i >= bytes.length - 22 - 0xffff; i -= 1) {
    if (u32(bytes, i) === 0x06054b50) return i;
  }
  return -1;
}

type Entrada = { metodo: number; comprimido: number; local: number };

function acharNoZip(bytes: Uint8Array, procurado: string): Entrada | null {
  const fim = fimDoDiretorio(bytes);
  if (fim < 0) throw new ErroArquivo(NAO_ABRIU);
  const total = u16(bytes, fim + 10);
  let posicao = u32(bytes, fim + 16);
  const nomes = new TextDecoder();
  for (let indice = 0; indice < total; indice += 1) {
    if (posicao + 46 > bytes.length || u32(bytes, posicao) !== 0x02014b50) throw new ErroArquivo(NAO_ABRIU);
    const tamanhoNome = u16(bytes, posicao + 28);
    const nome = nomes.decode(bytes.subarray(posicao + 46, posicao + 46 + tamanhoNome));
    if (nome === procurado) {
      return { metodo: u16(bytes, posicao + 10), comprimido: u32(bytes, posicao + 20), local: u32(bytes, posicao + 42) };
    }
    posicao += 46 + tamanhoNome + u16(bytes, posicao + 30) + u16(bytes, posicao + 32);
  }
  return null;
}

const FATIA_INFLAR = 64 * 1024;

async function inflar(dados: Uint8Array<ArrayBuffer>, teto: number): Promise<{ bytes: Uint8Array; incompleto: boolean }> {
  let lido = 0;
  const entrada = new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(controle) {
      if (lido >= dados.length) {
        controle.close();
        return;
      }
      controle.enqueue(dados.subarray(lido, lido + FATIA_INFLAR));
      lido += FATIA_INFLAR;
    },
  });
  const leitor = entrada.pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  let incompleto = false;
  try {
    while (true) {
      const { done, value } = await leitor.read();
      if (done) break;
      const cabe = Math.min(value.length, teto - total);
      partes.push(value.subarray(0, cabe));
      total += cabe;
      if (cabe < value.length || total >= teto) {
        incompleto = true;
        await leitor.cancel().catch(() => {});
        break;
      }
    }
  } catch {
    if (!total) throw new ErroArquivo(NAO_ABRIU);
    incompleto = true;
  }
  const bytes = new Uint8Array(total);
  let posicao = 0;
  for (const parte of partes) {
    bytes.set(parte, posicao);
    posicao += parte.length;
  }
  return { bytes, incompleto };
}

const ENTIDADES: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };

function desfazerEntidades(texto: string): string {
  return texto.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (inteiro, nome: string) => {
    if (nome[0] !== "#") return ENTIDADES[nome.toLowerCase()] ?? inteiro;
    const codigo = nome[1] === "x" || nome[1] === "X" ? Number.parseInt(nome.slice(2), 16) : Number(nome.slice(1));
    return Number.isInteger(codigo) && codigo > 0 && codigo <= 0x10ffff ? String.fromCodePoint(codigo) : "";
  });
}

export function textoDoXmlDoWord(xml: string): string {
  const saida: string[] = [];
  let linha: string[] = [];
  let celula: string[] | null = null;
  let fundoCelula = 0;
  let dentroTexto = false;
  let dentroRegua = false;
  const escrever = (texto: string) => (celula ? celula.push(texto) : saida.push(texto));
  for (const [token] of xml.matchAll(/<[^<>]*>|[^<]+/g)) {
    if (token[0] !== "<") {
      if (dentroTexto) escrever(desfazerEntidades(token));
      continue;
    }
    const tag = /^<(\/?)(?:[\w.-]+:)?([\w.-]+)[^>]*?(\/?)>$/.exec(token);
    if (!tag) continue;
    const [, fecha, nome, sozinha] = tag;
    const abre = !fecha;
    const vazia = Boolean(sozinha);
    if (nome === "t") dentroTexto = abre && !vazia;
    else if (nome === "tabs") dentroRegua = abre && !vazia;
    else if (nome === "tab" && abre && !dentroRegua) escrever("\t");
    else if ((nome === "br" || nome === "cr") && abre) escrever("\n");
    else if (nome === "noBreakHyphen" && abre) escrever("-");
    else if (nome === "p" && (fecha || vazia)) escrever(celula ? " " : "\n");
    else if (nome === "tc" && abre && !vazia) {
      fundoCelula += 1;
      if (fundoCelula === 1) celula = [];
    } else if (nome === "tc" && fecha) {
      fundoCelula = Math.max(0, fundoCelula - 1);
      if (fundoCelula === 0 && celula) {
        linha.push(celula.join("").replace(/\s+/g, " ").trim());
        celula = null;
      } else if (celula) celula.push(" | ");
    } else if (nome === "tr" && fecha && fundoCelula === 0) {
      saida.push(`${linha.join(" | ")}\n`);
      linha = [];
    }
  }
  if (linha.length) saida.push(`${linha.join(" | ")}\n`);
  return saida.join("");
}

export async function textoDoDocx(bytes: Uint8Array<ArrayBuffer>, { tetoXml = TETO_XML }: { tetoXml?: number } = {}): Promise<{ texto: string; incompleto: boolean }> {
  const entrada = acharNoZip(bytes, "word/document.xml");
  if (!entrada) throw new ErroArquivo(NAO_ABRIU);
  const { metodo, comprimido, local } = entrada;
  if (local + 30 > bytes.length || u32(bytes, local) !== 0x04034b50) throw new ErroArquivo(NAO_ABRIU);
  const inicio = local + 30 + u16(bytes, local + 26) + u16(bytes, local + 28);
  if (inicio + comprimido > bytes.length) throw new ErroArquivo(NAO_ABRIU);
  const dados = bytes.subarray(inicio, inicio + comprimido);
  let xml: { bytes: Uint8Array; incompleto: boolean };
  if (metodo === 0) xml = { bytes: dados.subarray(0, tetoXml), incompleto: dados.length > tetoXml };
  else if (metodo === 8) xml = await inflar(dados, tetoXml);
  else throw new ErroArquivo(NAO_ABRIU);
  return { texto: textoDoXmlDoWord(new TextDecoder().decode(xml.bytes)), incompleto: xml.incompleto };
}
