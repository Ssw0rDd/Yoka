import { diarioAtual } from "@/lib/diario/arquivo";
import { diaEmSaoPaulo } from "@/lib/planos/planos";
import { entrarNoPreparo, SEM_CACHE } from "@/lib/preparo/rota";
import { garantirSimuladoDeHoje, gerandoAgora, simuladoDoDia } from "@/lib/simulado/do-dia";
import { percentilDa } from "@/lib/simulado/entrega";
import { questaoPublica } from "@/lib/simulado/questoes";

export async function GET() {
  const entrada = await entrarNoPreparo("simulado", 90);
  if (!entrada.ok) return entrada.resposta;
  const diario = await diarioAtual();
  const agora = Date.now();
  const dia = diaEmSaoPaulo(agora);
  garantirSimuladoDeHoje(diario, agora);
  const preparo = diario.preparoAtual();
  const simulado = simuladoDoDia(preparo, dia);
  const minhas = (preparo.entregas[entrada.userId] ?? []).filter((entrega) => entrega.dia === dia);
  const gerando = gerandoAgora(dia);
  return Response.json({
    dia,
    gerando,
    provas: [10, 20, 30].map((tamanho) => {
      const prova = simulado?.provas.find((item) => item.tamanho === tamanho);
      const status = prova ? (prova.status === "falhou" && gerando ? "gerando" : prova.status) : "gerando";
      const entrega = prova ? minhas.find((item) => item.provaId === prova.id) : undefined;
      return {
        id: prova?.id ?? null,
        tamanho,
        status,
        questoes: prova?.status === "pronta" ? prova.itens.map(questaoPublica) : [],
        entrega: entrega ? { ...entrega, ...percentilDa(entrega.provaId, entrega.acertos, preparo.entregas) } : null,
      };
    }),
    redacao: simulado?.redacao ?? null,
    temas: (simulado?.temas ?? []).slice(0, 12).map((item) => item.tema),
  }, SEM_CACHE);
}
