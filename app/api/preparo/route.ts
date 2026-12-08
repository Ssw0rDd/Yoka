import { diarioAtual } from "@/lib/diario/arquivo";
import { resumoDoPreparo } from "@/lib/preparo/resumo";
import { entrarNoPreparo, SEM_CACHE } from "@/lib/preparo/rota";
import { garantirSimuladoDeHoje } from "@/lib/simulado/do-dia";

export async function GET() {
  const entrada = await entrarNoPreparo("preparo", 90);
  if (!entrada.ok) return entrada.resposta;
  const diario = await diarioAtual();
  garantirSimuladoDeHoje(diario);
  return Response.json(resumoDoPreparo(diario, entrada.userId), SEM_CACHE);
}
