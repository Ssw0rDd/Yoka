import { auth } from "@/auth";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { freioBloqueio } from "@/lib/api/bloqueio";
import { semSessao } from "@/lib/api/http";
import { PLANOS } from "@/lib/planos/planos";

// Plano atual, cota do dia, checkouts pendentes e as opções com o preço já descontado.
export async function GET() {
  const sessao = await auth();
  const userId = sessao?.user?.id;
  if (!userId) return semSessao();
  return operacaoDoUsuario(userId, async () => {
    if ((await auth())?.user?.id !== userId) return semSessao();
    const diario = await diarioAtual();
    const pessoa = diario.pessoaExistente(userId);
    if (!pessoa) return semSessao();
    const freio = await freioBloqueio(userId);
    if (freio) return freio;
    const plano = diario.planoDe(userId);
    const agora = Date.now();
    return Response.json({
      atual: plano.id,
      restantes: diario.restantes(userId),
      ate: pessoa.plano === plano.id ? pessoa.planoAte : null,
      teto: diario.tetoDoDia(userId, agora),
      pendentes: diario.checkoutsDoUsuario(userId).map(({ id, plano: destino, criadoEm, situacao }) => ({
        id, plano: destino, criadoEm, ...(situacao ? { situacao } : {}),
      })),
      opcoes: PLANOS.map((item) => ({
        id: item.id,
        nome: item.nome,
        precoCentavos: item.precoCentavos,
        perguntasDia: item.perguntasDia,
        resumo: item.resumo,
        precoFinal: diario.precoCobrado(item.id, agora),
        desconto: diario.descontoDe(item.id, agora),
        playground: item.playground,
        figuras: item.figuras,
        voz: item.voz,
        prioridade: item.prioridade,
        inclui: [
          `${item.perguntasDia} perguntas por dia`,
          item.playground ? "Playground" : "",
          item.figuras ? "Figuras" : "",
          item.voz ? "Voz" : "",
          item.prioridade === 2 ? "Fila da frente" : item.prioridade === 1 ? "Prioridade na fila" : "",
        ].filter(Boolean),
      })),
    }, { headers: { "Cache-Control": "private, no-store" } });
  });
}
