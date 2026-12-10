import { diarioAtual } from "@/lib/diario/arquivo";
import { listarAcervo } from "@/lib/livraria/armazem";
import { PROVAS_OFICIAIS } from "@/lib/livraria/oficiais";
import { itemPublico } from "@/lib/livraria/publico";
import { entrarNoPreparo, SEM_CACHE } from "@/lib/preparo/rota";

export async function GET() {
  const entrada = await entrarNoPreparo("livraria", 60);
  if (!entrada.ok) return entrada.resposta;
  const diario = await diarioAtual();
  const entregas = (diario.preparoAtual().entregasLivraria ?? {})[entrada.userId] ?? [];
  const itens = (await listarAcervo())
    .filter((item) => item.status === "publicada")
    .sort((a, b) => b.ano - a.ano || a.exame.localeCompare(b.exame) || a.rotulo.localeCompare(b.rotulo, "pt-BR"))
    .map((item) => itemPublico(item, entregas));
  return Response.json({ itens, oficiais: PROVAS_OFICIAIS }, SEM_CACHE);
}
