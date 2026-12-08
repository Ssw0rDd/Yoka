import { z } from "zod";
import { corpoJson, falha, invalido, naoEncontrado, semSessao } from "@/lib/api/http";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { usuarioId } from "@/lib/identidade/sessao";
import { comEstadoDeErro } from "@/lib/preparo/pessoa";
import { entrarNoPreparo } from "@/lib/preparo/rota";
import { MAX_REVISAO, pedidoDeRevisao } from "@/lib/simulado/revisao";

const corpoSchema = z.object({ ids: z.array(z.string().max(120)).min(1).max(MAX_REVISAO) });

export async function POST(req: Request) {
  const entrada = await entrarNoPreparo("erros-revisao", 30, true);
  if (!entrada.ok) return entrada.resposta;
  const corpo = corpoSchema.safeParse(await corpoJson(req));
  if (!corpo.success) return invalido(`Escolha de 1 a ${MAX_REVISAO} erros para revisar.`);
  const userId = entrada.userId;
  return operacaoDoUsuario(userId, async () => {
    if (await usuarioId() !== userId) return semSessao();
    const diario = await diarioAtual();
    const meus = diario.preparoAtual().erros[userId] ?? [];
    const escolhidos = corpo.data.ids.flatMap((id) => meus.filter((erro) => erro.id === id));
    if (!escolhidos.length) return naoEncontrado("Erro");
    const pedido = pedidoDeRevisao(escolhidos);
    try {
      await diario.alterarPreparo((atual) => {
        let preparo = atual;
        for (const erro of escolhidos) {
          if (erro.estado === "pendente") preparo = comEstadoDeErro(preparo, userId, erro.id, "revisada").preparo;
        }
        return { preparo, valor: undefined };
      });
    } catch {
      return falha(503, "INTERNO", "Não consegui guardar. Tente de novo.");
    }
    return Response.json(pedido);
  });
}
