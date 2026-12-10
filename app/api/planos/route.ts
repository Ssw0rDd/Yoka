import { auth } from "@/auth";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { freioBloqueio } from "@/lib/api/bloqueio";
import { semSessao } from "@/lib/api/http";
import { dadosDosPlanos } from "@/lib/planos/dados";

export async function GET() {
  const sessao = await auth();
  const userId = sessao?.user?.id;
  if (!userId) return semSessao();
  return operacaoDoUsuario(userId, async () => {
    if ((await auth())?.user?.id !== userId) return semSessao();
    const diario = await diarioAtual();
    if (!diario.pessoaExistente(userId)) return semSessao();
    const freio = await freioBloqueio(userId);
    if (freio) return freio;
    return Response.json(dadosDosPlanos(diario, userId), { headers: { "Cache-Control": "private, no-store" } });
  });
}
