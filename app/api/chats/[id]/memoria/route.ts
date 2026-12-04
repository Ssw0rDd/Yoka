import { abrirChat } from "@/lib/api/chat";
import { comChatAtual } from "@/lib/api/editar-chat";
import { falha, muitos, naoEncontrado } from "@/lib/api/http";
import { paraCliente } from "@/lib/diario/diario";
import { permitir } from "@/lib/limite";

type Contexto = { params: Promise<{ id: string }> };

// Esquece a memória do chat. O mapa mental e os cartões vão junto; as mensagens ficam, mas a memória nova só considera as próximas.
export async function DELETE(_req: Request, contexto: Contexto) {
  const aberto = await abrirChat((await contexto.params).id);
  if (!aberto.ok) return aberto.resposta;
  if (!permitir(`memoria-${aberto.userId}`, 20)) return muitos("Muitas alterações seguidas. Espere um pouco.");
  return comChatAtual(aberto, async ({ userId, diario, chat }) => {
    const anterior = {
      memory: chat.memory, memoryCutoff: chat.memoryCutoff, memoryRevision: chat.memoryRevision,
      mindMap: chat.mindMap, cartoes: chat.cartoes,
    };
    const esquecido = diario.esquecer(userId, chat.id);
    if (!esquecido) return naoEncontrado();
    const novaMemoria = esquecido.memory;
    const novaRevisao = esquecido.memoryRevision;
    const novoMapa = esquecido.mindMap;
    const novosCartoes = esquecido.cartoes;
    try {
      const salvo = await diario.confirmarEdicao(userId, esquecido, (atual) => {
        // Na falha do disco, restaura só o que ninguém mexeu depois da exclusão.
        if (atual.memory === novaMemoria && atual.memoryRevision === novaRevisao) {
          atual.memory = anterior.memory;
          atual.memoryCutoff = anterior.memoryCutoff;
          atual.memoryRevision = anterior.memoryRevision;
        }
        if (atual.mindMap === novoMapa) atual.mindMap = anterior.mindMap;
        if (atual.cartoes === novosCartoes) atual.cartoes = anterior.cartoes;
      });
      if (!salvo) return naoEncontrado();
    } catch {
      return falha(503, "INTERNO", "Não consegui guardar a exclusão da memória. Tente de novo.");
    }
    return Response.json({ chat: paraCliente(esquecido) });
  });
}
