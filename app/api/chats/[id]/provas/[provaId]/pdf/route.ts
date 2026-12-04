import { abrirChat } from "@/lib/api/chat";
import { falha, muitos, naoEncontrado } from "@/lib/api/http";
import { permitir } from "@/lib/limite";
import { gerarFolhaPdf } from "@/lib/prova/pdf";

export const runtime = "nodejs";

type Contexto = { params: Promise<{ id: string; provaId: string }> };

// Baixa a prova em PDF. Abre o chat só para leitura, então funciona durante a manutenção.
export async function GET(_req: Request, contexto: Contexto) {
  const { id, provaId } = await contexto.params;
  const aberto = await abrirChat(id, "leitura");
  if (!aberto.ok) return aberto.resposta;
  const prova = aberto.chat.provas.find((item) => item.id === provaId);
  if (!prova?.items.length) return naoEncontrado("Prova");
  if (!permitir(`prova-pdf-${aberto.userId}`, 10)) return muitos("Muitos downloads seguidos. Espere um minuto.");

  try {
    const bytes = await gerarFolhaPdf({ titulo: aberto.chat.title, criadaEm: prova.createdAt, questoes: prova.items });
    // O ID vira nome de arquivo no Content-Disposition; só passam caracteres seguros.
    const nome = provaId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 60) || "folha";
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="prova-yoka-${nome}.pdf"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return falha(503, "INTERNO", "Não consegui montar o PDF. Tente de novo.");
  }
}
