import { tituloDoItem } from "./entrega";
import type { ItemAcervo } from "./tipos";

const PEDACO = 256 * 1024;

function fluxoDe(bytes: Buffer): ReadableStream<Uint8Array> {
  let posicao = 0;
  return new ReadableStream<Uint8Array>({
    pull(controle) {
      if (posicao >= bytes.length) {
        controle.close();
        return;
      }
      const fim = Math.min(bytes.length, posicao + PEDACO);
      controle.enqueue(new Uint8Array(bytes.buffer, bytes.byteOffset + posicao, fim - posicao));
      posicao = fim;
    },
  });
}

export function respostaDoPdf(item: ItemAcervo, bytes: Buffer): Response {
  const nome = tituloDoItem(item).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "prova";
  return new Response(fluxoDe(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(bytes.length),
      "Content-Disposition": `inline; filename="${nome}.pdf"`,
      "Cache-Control": "private, max-age=604800, immutable",
    },
  });
}
