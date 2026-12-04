import { diarioAtual } from "@/lib/diario/arquivo";
import { paraCliente } from "@/lib/diario/diario";
import { freioBloqueio } from "@/lib/api/bloqueio";
import { falha, muitos, semSessao } from "@/lib/api/http";
import { usuarioId } from "@/lib/identidade/sessao";
import { permitir } from "@/lib/limite";
import { freioManutencao } from "@/lib/api/manutencao";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";

// Lista os chats da pessoa.
export async function GET() {
  const userId = await usuarioId();
  if (!userId) return semSessao();
  const freio = await freioBloqueio(userId);
  if (freio) return freio;
  const manutencao = await freioManutencao(userId);
  if (manutencao) return manutencao;
  if (!permitir(`chats-lista-${userId}`, 120)) return muitos("Muitas consultas seguidas. Espere um minuto.");
  return operacaoDoUsuario(userId, async () => {
    if (await usuarioId() !== userId) return semSessao();
    const diario = await diarioAtual();
    return Response.json({ chats: diario.listar(userId) }, { headers: { "Cache-Control": "private, no-store" } });
  });
}

// Cria um chat vazio e só responde depois de gravado em disco.
export async function POST() {
  const userId = await usuarioId();
  if (!userId) return semSessao();
  const freio = await freioBloqueio(userId);
  if (freio) return freio;
  const manutencao = await freioManutencao(userId);
  if (manutencao) return manutencao;
  if (!permitir(`chats-${userId}`, 30)) return muitos("Muitos chats seguidos. Espere um minuto.");
  return operacaoDoUsuario(userId, async () => {
    if (await usuarioId() !== userId) return semSessao();
    const diario = await diarioAtual();
    let chat;
    try {
      chat = await diario.criarConfirmado(userId);
    } catch {
      return falha(503, "INTERNO", "Não consegui criar o chat. Tente de novo.");
    }
    return Response.json({ chat: paraCliente(chat) }, { status: 201 });
  });
}
