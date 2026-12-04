import { z } from "zod";
import { abrirChat } from "@/lib/api/chat";
import { comChatAtual } from "@/lib/api/editar-chat";
import { corpoJson, falha, invalido, muitos, naoEncontrado } from "@/lib/api/http";
import { paraCliente } from "@/lib/diario/diario";
import { permitir } from "@/lib/limite";
import { corrigirDesafio } from "@/lib/desafio/jogar";

const entrega = z.object({
  respostas: z
    .array(
      z.object({
        id: z.string().min(1).max(32),
        key: z.string().max(2).optional(),
      }),
    )
    .max(10),
});

// Corrige a entrega do desafio do chat e guarda o placar.
export async function POST(req: Request, contexto: { params: Promise<{ id: string; desafioId: string }> }) {
  const { id, desafioId } = await contexto.params;
  const aberto = await abrirChat(id);
  if (!aberto.ok) return aberto.resposta;
  if (!permitir(`desafio-${aberto.userId}`, 30)) return muitos("Muitas entregas. Espere um minuto.");
  const corpo = entrega.safeParse(await corpoJson(req));
  if (!corpo.success) return invalido("Entregue as respostas do desafio.");
  return comChatAtual(aberto, async ({ userId, diario, chat }) => {
    const gabarito = chat.desafio;
    // O gabarito fica só no servidor (chat.desafio) e vale para o desafio em andamento.
    if (!gabarito || gabarito.provaId !== desafioId) return naoEncontrado("Desafio");
    const { resultados, score } = corrigirDesafio(gabarito.items, corpo.data.respostas);
    chat.desafios = (chat.desafios ?? []).map((item) =>
      item.id === desafioId ? { ...item, respostas: corpo.data.respostas, resultados, score } : item,
    );
    try {
      const salvo = await diario.confirmarEdicao(userId, chat, (atual) => {
        atual.desafios = (atual.desafios ?? []).map((item) =>
          item.id === desafioId ? { ...item, respostas: null, resultados: null, score: null } : item,
        );
      });
      if (!salvo) return naoEncontrado();
    } catch {
      return falha(503, "INTERNO", "Não consegui guardar o placar. Tente de novo.");
    }
    return Response.json({ chat: paraCliente(chat) });
  });
}
