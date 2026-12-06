import { z } from "zod";
import { abrirChat } from "@/lib/api/chat";
import { comChatAtual } from "@/lib/api/editar-chat";
import { corpoJson, falha, invalido, muitos, naoEncontrado } from "@/lib/api/http";
import { paraCliente } from "@/lib/diario/diario";
import { permitir } from "@/lib/limite";
import { adicionarNo } from "@/lib/mapa/nos";

const novoSchema = z.object({
  title: z.string().trim().min(1).max(60),
  parentId: z.string().max(80).nullable(),
});

export async function POST(req: Request, contexto: { params: Promise<{ id: string }> }) {
  const aberto = await abrirChat((await contexto.params).id);
  if (!aberto.ok) return aberto.resposta;
  if (!permitir(`ramo-${aberto.userId}`, 60)) return muitos("Muitos ramos seguidos. Espere um pouco.");
  const novo = novoSchema.safeParse(await corpoJson(req));
  if (!novo.success) return invalido("O ramo precisa de um nome de 1 a 60 caracteres.");
  return comChatAtual(aberto, async ({ userId, diario, chat }) => {
    const anteriores = chat.mindMap;
    const nos = adicionarNo(anteriores, novo.data.title, novo.data.parentId);
    if (!nos) return falha(409, "CONFLITO", "Não deu para pendurar o ramo aí. O mapa pode estar cheio.");
    chat.mindMap = nos;
    try {
      const salvo = await diario.confirmarEdicao(userId, chat, (atual) => {
        if (atual.mindMap === nos) atual.mindMap = anteriores;
      });
      if (!salvo) return naoEncontrado();
    } catch {
      return falha(503, "INTERNO", "Não consegui guardar o ramo. Tente de novo.");
    }
    return Response.json({ chat: paraCliente(chat) }, { status: 201 });
  });
}
