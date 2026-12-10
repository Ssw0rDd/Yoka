import { naoEncontrado } from "@/lib/api/http";
import { diarioAtual } from "@/lib/diario/arquivo";
import { itemDoAcervo, lerConteudoAcervo } from "@/lib/livraria/armazem";
import { corrigirLivraria } from "@/lib/livraria/entrega";
import { cartaoDe, editalPublico, itemPublico } from "@/lib/livraria/publico";
import { entrarNoPreparo, SEM_CACHE } from "@/lib/preparo/rota";

export async function GET(_req: Request, contexto: { params: Promise<{ id: string }> }) {
  const entrada = await entrarNoPreparo("livraria-item", 60);
  if (!entrada.ok) return entrada.resposta;
  const { id } = await contexto.params;
  const item = await itemDoAcervo(id);
  if (!item || item.status !== "publicada") return naoEncontrado("Item da Livraria");
  const conteudo = await lerConteudoAcervo(id);
  if (!conteudo) return naoEncontrado("Item da Livraria");
  const diario = await diarioAtual();
  const entregas = ((diario.preparoAtual().entregasLivraria ?? {})[entrada.userId] ?? []).filter((entrega) => entrega.itemId === id);
  const ultima = item.tipo === "prova" ? entregas[entregas.length - 1] : undefined;
  return Response.json({
    item: itemPublico(item, entregas),
    ...(item.tipo === "prova"
      ? {
          cartao: cartaoDe(item, conteudo),
          entregas: [...entregas].reverse().slice(0, 10),
          ...(ultima ? { ultima: { entrega: ultima, resultados: corrigirLivraria(item, conteudo, ultima.respostas, ultima.lingua, ultima.segundos).resultados } } : {}),
        }
      : { edital: editalPublico(conteudo) }),
  }, SEM_CACHE);
}
