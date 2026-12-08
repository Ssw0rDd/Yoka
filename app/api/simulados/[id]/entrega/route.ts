import { z } from "zod";
import { corpoJson, falha, invalido, naoEncontrado } from "@/lib/api/http";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { usuarioId } from "@/lib/identidade/sessao";
import { semSessao } from "@/lib/api/http";
import { comEntrega } from "@/lib/preparo/pessoa";
import { entrarNoPreparo } from "@/lib/preparo/rota";
import { corrigirEntrega, errosDaEntrega, percentilDa } from "@/lib/simulado/entrega";

const corpoSchema = z.object({
  respostas: z.array(z.object({ id: z.string().max(60), key: z.string().max(2).optional() })).max(40),
  segundos: z.number().nullable().optional(),
});

export async function POST(req: Request, contexto: { params: Promise<{ id: string }> }) {
  const entrada = await entrarNoPreparo("simulado-entrega", 12, true);
  if (!entrada.ok) return entrada.resposta;
  const { id } = await contexto.params;
  const corpo = corpoSchema.safeParse(await corpoJson(req));
  if (!corpo.success) return invalido("Respostas em formato inesperado.");
  const userId = entrada.userId;
  return operacaoDoUsuario(userId, async () => {
    if (await usuarioId() !== userId) return semSessao();
    const diario = await diarioAtual();
    const preparo = diario.preparoAtual();
    const simulado = preparo.simulados.slice(0, 3).find((item) => item.provas.some((prova) => prova.id === id));
    const prova = simulado?.provas.find((item) => item.id === id);
    if (!simulado || !prova || prova.status !== "pronta") return naoEncontrado("Prova");
    if ((preparo.entregas[userId] ?? []).some((entrega) => entrega.provaId === id)) {
      return falha(409, "CONFLITO", "Você já entregou esta prova.");
    }
    const entrega = corrigirEntrega(prova, simulado.dia, corpo.data.respostas, corpo.data.segundos ?? null);
    try {
      await diario.alterarPreparo((atual) => ({ preparo: comEntrega(atual, userId, entrega, errosDaEntrega(prova, entrega)), valor: undefined }));
    } catch {
      return falha(503, "INTERNO", "Não consegui guardar a entrega. Tente de novo.");
    }
    return Response.json({ entrega: { ...entrega, ...percentilDa(id, entrega.acertos, diario.preparoAtual().entregas) } }, { status: 201 });
  });
}
