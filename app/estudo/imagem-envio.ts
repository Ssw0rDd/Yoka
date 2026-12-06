// Prepara no navegador a imagem que vai junto da pergunta: endireita foto de celular, reduz,
// passa para JPEG (o que tira EXIF e localização) e cabe no teto do servidor (lib/diario/imagens.ts).

export type ImagemAnexada = { base64: string; url: string };

// Abaixo do teto do servidor (1,5 MB), com folga.
const TETO_BYTES = 1_400_000;
// Arquivo maior que isso nem é aberto: uma foto de celular comum fica bem abaixo.
const TETO_ARQUIVO = 25 * 1024 * 1024;
// Tamanho e qualidade, do melhor para o mais leve, até caber.
const TENTATIVAS: [lado: number, qualidade: number][] = [[1600, 0.85], [1600, 0.72], [1280, 0.7], [1024, 0.62]];

export class ErroImagem extends Error {}

export function imagemDeBase64(base64: string): ImagemAnexada {
  return { base64, url: `data:image/jpeg;base64,${base64}` };
}

function comoDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolver, rejeitar) => {
    const leitor = new FileReader();
    leitor.onload = () => resolver(String(leitor.result));
    leitor.onerror = () => rejeitar(leitor.error);
    leitor.readAsDataURL(blob);
  });
}

function paraJpeg(canvas: HTMLCanvasElement, qualidade: number): Promise<Blob | null> {
  return new Promise((resolver) => canvas.toBlob(resolver, "image/jpeg", qualidade));
}

export async function prepararImagem(arquivo: Blob): Promise<ImagemAnexada> {
  if (arquivo.type && !arquivo.type.startsWith("image/")) throw new ErroImagem("Esse arquivo não é uma imagem.");
  if (arquivo.size > TETO_ARQUIVO) throw new ErroImagem("Essa imagem passa de 25 MB. Tire um print ou uma foto menor.");
  let bitmap: ImageBitmap;
  try {
    // from-image aplica a rotação que a câmera gravou no EXIF.
    bitmap = await createImageBitmap(arquivo, { imageOrientation: "from-image" });
  } catch {
    throw new ErroImagem("Não consegui abrir essa imagem. Use JPEG, PNG ou WebP.");
  }
  try {
    for (const [lado, qualidade] of TENTATIVAS) {
      const escala = Math.min(1, lado / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * escala));
      canvas.height = Math.max(1, Math.round(bitmap.height * escala));
      const contexto = canvas.getContext("2d");
      if (!contexto) throw new ErroImagem("O navegador não deixou preparar a imagem.");
      // PNG transparente vira fundo branco, não preto, no JPEG.
      contexto.fillStyle = "#fff";
      contexto.fillRect(0, 0, canvas.width, canvas.height);
      contexto.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await paraJpeg(canvas, qualidade);
      if (blob && blob.size <= TETO_BYTES) {
        const url = await comoDataUrl(blob);
        return { base64: url.slice(url.indexOf(",") + 1), url };
      }
    }
    throw new ErroImagem("A imagem ficou grande demais mesmo reduzida. Tente recortar.");
  } finally {
    bitmap.close();
  }
}

// Primeira imagem de uma lista de arquivos (colar ou arrastar), se houver.
export function primeiraImagem(arquivos: FileList | readonly File[] | null | undefined): File | null {
  if (!arquivos) return null;
  for (const arquivo of Array.from(arquivos)) if (arquivo.type.startsWith("image/")) return arquivo;
  return null;
}
