import { abrirChat } from "@/lib/api/chat";
import { comChatAtual } from "@/lib/api/editar-chat";
import { falha, muitos, naoEncontrado } from "@/lib/api/http";
import { paraCliente } from "@/lib/diario/diario";
import { permitir } from "@/lib/limite";
import { removerNo } from "@/lib/mapa/nos";

// Remove um ramo criado pela pessoa. Os ramos que o Yoka gerou não saem por aqui.
export async function DELETE(_req: Request, contexto: { params: Promise<{ id: string; noId: string }> }) {
  const { id, noId } = await contexto.params;
  const aberto = await abrirChat(id);
  if (!aberto.ok) return aberto.resposta;
  if (!permitir(`ramo-${aberto.userId}`, 60)) return muitos("Muitos ramos seguidos. Espere um pouco.");
  return comChatAtual(aberto, async ({ userId, diario, chat }) => {
    const anteriores = chat.mindMap;
    const nos = removerNo(anteriores, noId);
    if (nos === "nao-achado") return naoEncontrado("Ramo");
    if (nos === "nao-manual") {
      return falha(409, "CONFLITO", "Só dá para remover ramos que você criou. Os do Yoka seguem a aula.");
    }
    chat.mindMap = nos;
    try {
      const salvo = await diario.confirmarEdicao(userId, chat, (atual) => {
        if (atual.mindMap === nos) atual.mindMap = anteriores;
      });
      if (!salvo) return naoEncontrado();
    } catch {
      return falha(503, "INTERNO", "Não consegui remover o ramo. Tente de novo.");
    }
    return Response.json({ chat: paraCliente(chat) });
  });
}
