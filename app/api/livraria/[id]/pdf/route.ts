import { naoEncontrado } from "@/lib/api/http";
import { itemDoAcervo, lerPdf } from "@/lib/livraria/armazem";
import { respostaDoPdf } from "@/lib/livraria/resposta-pdf";
import { entrarNoPreparo } from "@/lib/preparo/rota";

export async function GET(_req: Request, contexto: { params: Promise<{ id: string }> }) {
  const entrada = await entrarNoPreparo("livraria-pdf", 40);
  if (!entrada.ok) return entrada.resposta;
  const { id } = await contexto.params;
  const item = await itemDoAcervo(id);
  if (!item || item.status !== "publicada") return naoEncontrado("PDF");
  const bytes = await lerPdf(id);
  if (!bytes) return naoEncontrado("PDF");
  return respostaDoPdf(item, bytes);
}
