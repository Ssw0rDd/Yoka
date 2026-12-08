import { z } from "zod";
import { corpoJson, falha, invalido, naoEncontrado, semSessao } from "@/lib/api/http";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { usuarioId } from "@/lib/identidade/sessao";
import { comEntregaPessoal } from "@/lib/preparo/pessoa";
import { entrarNoPreparo } from "@/lib/preparo/rota";
import { gravarConteudo, lerConteudo } from "@/lib/simulado/arquivo-prova";
import { corrigirProvaPessoal, MINIMO_PARA_FAZER, prontasDe, TAMANHO_MAX } from "@/lib/simulado/prova-pessoal";
import { gerandoAgora } from "@/lib/simulado/provas-pessoais";

const corpoSchema = z.object({
  respostas: z.array(z.object({ id: z.string().max(80), key: z.string().max(2).optional() })).max(TAMANHO_MAX + 20),
  segundos: z.number().nullable().optional(),
});

export async function POST(req: Request, contexto: { params: Promise<{ id: string }> }) {
  const entrada = await entrarNoPreparo("prova-entrega", 12, true);
  if (!entrada.ok) return entrada.resposta;
  const { id } = await contexto.params;
  const corpo = corpoSchema.safeParse(await corpoJson(req));
  if (!corpo.success) return invalido("Respostas em formato inesperado.");
  const userId = entrada.userId;
  return operacaoDoUsuario(userId, async () => {
    if (await usuarioId() !== userId) return semSessao();
    const diario = await diarioAtual();
    const prova = (diario.preparoAtual().provasPessoais[userId] ?? []).find((item) => item.id === id);
    if (!prova) return naoEncontrado("Prova");
    if (prova.entrega) return falha(409, "CONFLITO", "Você já entregou esta prova.");
    if (gerandoAgora(id)) return falha(409, "CONFLITO", "A prova ainda está sendo montada.");
    const conteudo = await lerConteudo(userId, id);
    if (!conteudo) return falha(503, "INTERNO", "Não consegui abrir as questões desta prova.");
    const itens = prontasDe(conteudo);
    if (itens.length < MINIMO_PARA_FAZER) return falha(409, "CONFLITO", "A prova ainda não tem questões suficientes.");
    const correcao = corrigirProvaPessoal(itens, corpo.data.respostas, corpo.data.segundos ?? null);
    try {
      await gravarConteudo(userId, id, { ...conteudo, respostas: correcao.respostas, resultados: correcao.resultados });
      await diario.alterarPreparo((atual) => ({ preparo: comEntregaPessoal(atual, userId, id, correcao.entrega, correcao.erros), valor: undefined }));
    } catch {
      return falha(503, "INTERNO", "Não consegui guardar a entrega. Tente de novo.");
    }
    return Response.json({ entrega: correcao.entrega, respostas: correcao.respostas, resultados: correcao.resultados, erros: correcao.erros.length }, { status: 201 });
  });
}
