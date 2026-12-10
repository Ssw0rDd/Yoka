import { z } from "zod";
import { corpoJson, falha, invalido, naoEncontrado, semSessao } from "@/lib/api/http";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { usuarioId } from "@/lib/identidade/sessao";
import { itemDoAcervo, lerConteudoAcervo } from "@/lib/livraria/armazem";
import { corrigirLivraria } from "@/lib/livraria/entrega";
import { itemPublico } from "@/lib/livraria/publico";
import { comEntregaLivraria } from "@/lib/preparo/pessoa";
import { entrarNoPreparo } from "@/lib/preparo/rota";

const corpoSchema = z.object({
  respostas: z.array(z.object({ numero: z.number().int().min(1).max(300), letra: z.string().max(2) })).max(400),
  lingua: z.enum(["ingles", "espanhol"]).nullable().optional(),
  segundos: z.number().nullable().optional(),
});

export async function POST(req: Request, contexto: { params: Promise<{ id: string }> }) {
  const entrada = await entrarNoPreparo("livraria-entrega", 10, true);
  if (!entrada.ok) return entrada.resposta;
  const { id } = await contexto.params;
  const corpo = corpoSchema.safeParse(await corpoJson(req));
  if (!corpo.success) return invalido("Respostas em formato inesperado.");
  const item = await itemDoAcervo(id);
  if (!item || item.status !== "publicada" || item.tipo !== "prova") return naoEncontrado("Prova");
  const conteudo = await lerConteudoAcervo(id);
  if (!conteudo || !Object.keys(conteudo.gabarito).length) return falha(409, "CONFLITO", "Esta prova ainda não tem gabarito.");
  const userId = entrada.userId;
  return operacaoDoUsuario(userId, async () => {
    if (await usuarioId() !== userId) return semSessao();
    const diario = await diarioAtual();
    const correcao = corrigirLivraria(item, conteudo, corpo.data.respostas, corpo.data.lingua ?? null, corpo.data.segundos ?? null);
    try {
      await diario.alterarPreparo((atual) => ({ preparo: comEntregaLivraria(atual, userId, correcao.entrega, correcao.erros, correcao.acertadas, correcao.erradas), valor: undefined }));
    } catch {
      return falha(503, "INTERNO", "Não consegui guardar a entrega. Tente de novo.");
    }
    diario.registrarLog("livraria", `${correcao.entrega.titulo}: ${correcao.entrega.acertos}/${correcao.entrega.total}`, userId);
    const entregas = (diario.preparoAtual().entregasLivraria ?? {})[userId] ?? [];
    return Response.json({
      entrega: correcao.entrega,
      resultados: correcao.resultados,
      erros: correcao.erros.length,
      item: itemPublico(item, entregas),
    }, { status: 201 });
  });
}
