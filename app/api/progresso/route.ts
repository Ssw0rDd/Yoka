import { freioBloqueio } from "@/lib/api/bloqueio";
import { invalido, muitos, naoEncontrado, semSessao } from "@/lib/api/http";
import { freioManutencao } from "@/lib/api/manutencao";
import { diarioAtual } from "@/lib/diario/arquivo";
import { paraCliente } from "@/lib/diario/diario";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { usuarioId } from "@/lib/identidade/sessao";
import { permitir } from "@/lib/limite";
import { resumirProgresso } from "@/lib/progresso/resumo";

export async function GET(req: Request) {
  const userId = await usuarioId();
  if (!userId) return semSessao();
  const chatId = new URL(req.url).searchParams.get("chatId")?.trim();
  if (!chatId || chatId.length > 100) return invalido("Informe o chatId.");
  const bloqueio = await freioBloqueio(userId);
  if (bloqueio) return bloqueio;
  const manutencao = await freioManutencao(userId);
  if (manutencao) return manutencao;
  if (!permitir(`progresso-${userId}`, 120)) return muitos("Muitas consultas seguidas. Espere um minuto.");

  return operacaoDoUsuario(userId, async () => {
    if (await usuarioId() !== userId) return semSessao();
    const diario = await diarioAtual();
    const chat = diario.ler(userId, chatId);
    if (!chat) return naoEncontrado();
    const progresso = resumirProgresso(paraCliente(chat), diario.lerPerfil(userId));
    return Response.json({ progresso }, { headers: { "Cache-Control": "private, no-store" } });
  });
}
