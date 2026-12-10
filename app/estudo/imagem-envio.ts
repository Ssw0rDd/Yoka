export type ImagemAnexada = { base64: string; url: string };

const TETO_BYTES = 1_400_000;
const TETO_ARQUIVO = 25 * 1024 * 1024;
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
    bitmap = await createImageBitmap(arquivo, { imageOrientation: "from-image" });
  } catch {
    const nome = arquivo instanceof File ? arquivo.name : "";
    if (/^image\/hei[cf]/i.test(arquivo.type) || /\.hei[cf]$/i.test(nome)) {
      throw new ErroImagem("Foto HEIC do iPhone não abre aqui. Mande um print dela ou use Ajustes › Câmera › Formatos › Mais compatível.");
    }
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
      contexto.imageSmoothingEnabled = true;
      contexto.imageSmoothingQuality = "high";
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
