import { readFile } from "node:fs/promises";
import { join } from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PageSizes, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { ItemProva } from "@/lib/tutor/types";

// Gera a folha da prova em PDF A4 para imprimir, sem gabarito.
type Folha = { titulo: string; criadaEm: string; questoes: ItemProva[] };

const MARGEM = 46;
const LARGURA = PageSizes.A4[0] - MARGEM * 2;

// Troca por "?" o caractere que a Lato não tem; sem isso o pdf-lib lança no meio da folha.
function textoDaFonte(fonte: PDFFont, texto: string, validos: Map<string, boolean>): string {
  return Array.from(texto).map((caractere) => {
    const conhecido = validos.get(caractere);
    if (conhecido !== undefined) return conhecido ? caractere : "?";
    try {
      fonte.encodeText(caractere);
      validos.set(caractere, true);
      return caractere;
    } catch {
      validos.set(caractere, false);
      return "?";
    }
  }).join("");
}

function quebrarLinhas(fonte: PDFFont, texto: string, tamanho: number): string[] {
  const linhas: string[] = [];
  for (const paragrafo of texto.split(/\r?\n/)) {
    let linha = "";
    for (const palavra of paragrafo.trim().split(/\s+/).filter(Boolean)) {
      const proposta = linha ? `${linha} ${palavra}` : palavra;
      if (fonte.widthOfTextAtSize(proposta, tamanho) <= LARGURA) {
        linha = proposta;
        continue;
      }
      if (linha) linhas.push(linha);
      linha = "";
      if (fonte.widthOfTextAtSize(palavra, tamanho) <= LARGURA) {
        linha = palavra;
        continue;
      }
      // Palavra maior que a linha (URL, fórmula) é cortada por caractere.
      for (const caractere of palavra) {
        if (linha && fonte.widthOfTextAtSize(linha + caractere, tamanho) > LARGURA) {
          linhas.push(linha);
          linha = "";
        }
        linha += caractere;
      }
    }
    linhas.push(linha.trimEnd());
  }
  return linhas;
}

export async function gerarFolhaPdf({ titulo, criadaEm, questoes }: Folha): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  // Fonte embutida porque as fontes padrão do PDF só conhecem WinAnsi; a Lato cobre bem mais caracteres.
  const fonteBytes = await readFile(join(process.cwd(), "lib", "prova", "fonts", "Lato-Regular.ttf"));
  const fonte = await pdf.embedFont(fonteBytes, { subset: true });
  const validos = new Map<string, boolean>();
  pdf.setTitle(`Prova Yoka - ${titulo.slice(0, 80)}`);
  pdf.setCreator("Yoka");

  let pagina: PDFPage = pdf.addPage(PageSizes.A4);
  let y = pagina.getHeight() - MARGEM;
  const paginas = [pagina];
  const novaPagina = () => {
    pagina = pdf.addPage(PageSizes.A4);
    paginas.push(pagina);
    y = pagina.getHeight() - MARGEM;
  };
  const caber = (altura: number) => {
    if (y - altura < MARGEM + 22) novaPagina();
  };
  const escrever = (texto: string, tamanho = 11, entrelinha = 17, cor = rgb(0.1, 0.08, 0.11)) => {
    for (const linha of quebrarLinhas(fonte, textoDaFonte(fonte, texto, validos), tamanho)) {
      caber(entrelinha);
      if (linha) pagina.drawText(linha, { x: MARGEM, y, size: tamanho, font: fonte, color: cor });
      y -= entrelinha;
    }
  };
  const espacoResposta = (quantidade: number) => {
    for (let linha = 0; linha < quantidade; linha++) {
      caber(19);
      y -= 16;
      pagina.drawLine({ start: { x: MARGEM, y }, end: { x: MARGEM + LARGURA, y }, thickness: 0.5, color: rgb(0.78, 0.76, 0.79) });
      y -= 3;
    }
  };

  const tituloFolha = titulo.trim() ? `Prova de ${titulo.trim().slice(0, 100)}` : "Prova";
  escrever(tituloFolha, 19, 26, rgb(0.37, 0.13, 0.76));
  const data = new Date(criadaEm);
  if (!Number.isNaN(data.getTime())) {
    escrever(new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "America/Sao_Paulo" }).format(data), 9, 16, rgb(0.35, 0.33, 0.37));
  }
  y -= 9;
  escrever("Nome: ____________________________________   Data: ____/____/________", 10, 20);
  y -= 11;

  for (const [indice, questao] of questoes.entries()) {
    caber(72);
    escrever(`${indice + 1}. ${questao.stem.slice(0, 3000)}`, 11, 18);
    y -= 4;
    if (questao.kind === "multipla") {
      for (const opcao of questao.choices.slice(0, 6)) escrever(`${opcao.key}) ${opcao.label.slice(0, 1000)}`, 10, 16);
      y -= 13;
    } else {
      espacoResposta(questao.kind === "rascunho" ? 8 : 5);
      y -= 10;
    }
  }

  // Rodapé no fim, quando já se sabe o total de páginas.
  paginas.forEach((folha, indice) => {
    folha.drawText(`Yoka  |  ${indice + 1}/${paginas.length}`, {
      x: MARGEM,
      y: 22,
      size: 8,
      font: fonte,
      color: rgb(0.45, 0.43, 0.47),
    });
  });
  return pdf.save();
}
