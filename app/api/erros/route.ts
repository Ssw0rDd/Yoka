import { z } from "zod";
import { corpoJson, falha, invalido, naoEncontrado, semSessao } from "@/lib/api/http";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { usuarioId } from "@/lib/identidade/sessao";
import { diaEmSaoPaulo } from "@/lib/planos/planos";
import { comDiaMarcado } from "@/lib/preparo/ofensiva";
import { comEstadoDeErro } from "@/lib/preparo/pessoa";
import { entrarNoPreparo, SEM_CACHE } from "@/lib/preparo/rota";
import { questaoPublica } from "@/lib/simulado/questoes";

export async function GET() {
  const entrada = await entrarNoPreparo("erros", 60);
  if (!entrada.ok) return entrada.resposta;
  const diario = await diarioAtual();
  const erros = [...(diario.preparoAtual().erros[entrada.userId] ?? [])].reverse();
  return Response.json({
    erros: erros.map((erro) => ({
      id: erro.id,
      estado: erro.estado,
      em: erro.em,
      marcada: erro.marcada,
      questao: questaoPublica(erro.questao),
      ...(erro.origem ? { origem: erro.origem } : {}),
    })),
  }, SEM_CACHE);
}

const corpoSchema = z.object({
  id: z.string().max(80),
  resposta: z.string().regex(/^[A-Ea-e]$/).optional(),
  estado: z.enum(["pendente", "revisada", "dominada"]).optional(),
});

export async function PATCH(req: Request) {
  const entrada = await entrarNoPreparo("erros-mudar", 60, true);
  if (!entrada.ok) return entrada.resposta;
  const corpo = corpoSchema.safeParse(await corpoJson(req));
  if (!corpo.success || (!corpo.data.resposta && !corpo.data.estado)) return invalido();
  const userId = entrada.userId;
  return operacaoDoUsuario(userId, async () => {
    if (await usuarioId() !== userId) return semSessao();
    const diario = await diarioAtual();
    const erro = (diario.preparoAtual().erros[userId] ?? []).find((item) => item.id === corpo.data.id);
    if (!erro) return naoEncontrado("Erro");
    const certa = corpo.data.resposta ? corpo.data.resposta.toUpperCase() === erro.questao.answer : null;
    const estado = certa === null ? corpo.data.estado! : certa ? "dominada" : "pendente";
    try {
      await diario.alterarPreparo((atual) => {
        const mudado = comEstadoDeErro(atual, userId, erro.id, estado).preparo;
        return { preparo: certa === null ? mudado : comDiaMarcado(mudado, userId, diaEmSaoPaulo()), valor: undefined };
      });
    } catch {
      return falha(503, "INTERNO", "Não consegui guardar. Tente de novo.");
    }
    return Response.json({
      estado,
      ...(certa === null ? {} : { certa, answer: erro.questao.answer, why: erro.questao.why }),
    });
  });
}
