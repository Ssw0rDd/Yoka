import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { semSessao } from "./http";
import { abrirChat, type ChatAberto } from "./chat";

type Aberto = Extract<ChatAberto, { ok: true }>;

export function comChatAtual(aberto: Aberto, executar: (atual: Aberto) => Promise<Response>): Promise<Response> {
  return operacaoDoUsuario(aberto.userId, async () => {
    const atual = await abrirChat(aberto.chat.id);
    if (!atual.ok) return atual.resposta;
    if (atual.userId !== aberto.userId) return semSessao();
    return executar(atual);
  });
}
