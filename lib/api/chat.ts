import { diarioAtual, type DiarioArquivo } from "@/lib/diario/arquivo";
import type { Chat } from "@/lib/diario/diario";
import { usuarioId } from "@/lib/identidade/sessao";
import { freioBloqueio } from "./bloqueio";
import { freioManutencao } from "./manutencao";
import { naoEncontrado, semSessao } from "./http";

export type ChatAberto =
  | { ok: true; userId: string; diario: DiarioArquivo; chat: Chat }
  | { ok: false; resposta: Response };

// Leituras continuam disponíveis durante manutenção; mutações passam pelo freio aqui
// e novamente pela fila em comChatAtual. Chat de outra pessoa é 404, não 403.
export async function abrirChat(id: string, acesso: "leitura" | "mutacao" = "mutacao"): Promise<ChatAberto> {
  const userId = await usuarioId();
  if (!userId) return { ok: false, resposta: semSessao() };
  const diario = await diarioAtual();
  const freio = await freioBloqueio(userId);
  if (freio) return { ok: false, resposta: freio };
  if (acesso === "mutacao") {
    const manutencao = await freioManutencao(userId);
    if (manutencao) return { ok: false, resposta: manutencao };
  }
  const chat = diario.ler(userId, id);
  if (!chat) return { ok: false, resposta: naoEncontrado() };
  return { ok: true, userId, diario, chat };
}
