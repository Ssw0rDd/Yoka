import { exigirAdmin } from "@/lib/admin/acesso";
import { naoEncontrado } from "@/lib/api/http";
import { itemDoAcervo, lerPdf } from "@/lib/livraria/armazem";
import { respostaDoPdf } from "@/lib/livraria/resposta-pdf";

export async function GET(_req: Request, contexto: { params: Promise<{ id: string }> }) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  const { id } = await contexto.params;
  const item = await itemDoAcervo(id);
  const bytes = item ? await lerPdf(id) : null;
  if (!item || !bytes) return naoEncontrado("PDF");
  return respostaDoPdf(item, bytes);
}
