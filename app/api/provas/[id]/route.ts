import { z } from "zod";
import { corpoJson, falha, invalido, naoEncontrado, semSessao } from "@/lib/api/http";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { usuarioId } from "@/lib/identidade/sessao";
import { comProvaPessoal } from "@/lib/preparo/pessoa";
import { entrarNoPreparo, SEM_CACHE } from "@/lib/preparo/rota";
import { apagarConteudo, lerConteudo } from "@/lib/simulado/arquivo-prova";
import { prontasDe } from "@/lib/simulado/prova-pessoal";
import { gerandoAgora, gerandoDaPessoa, iniciarGeracao, pararGeracao, provaPublica } from "@/lib/simulado/provas-pessoais";
import { questaoPublica } from "@/lib/simulado/questoes";

type Contexto = { params: Promise<{ id: string }> };

export async function GET(_req: Request, contexto: Contexto) {
  const entrada = await entrarNoPreparo("prova-ler", 120);
  if (!entrada.ok) return entrada.resposta;
  const { id } = await contexto.params;
  const diario = await diarioAtual();
  const prova = (diario.preparoAtual().provasPessoais[entrada.userId] ?? []).find((item) => item.id === id);
  if (!prova) return naoEncontrado("Prova");
  const conteudo = await lerConteudo(entrada.userId, id);
  if (!conteudo) return falha(503, "INTERNO", "Não consegui abrir as questões desta prova.");
  const questoes = prontasDe(conteudo);
  return Response.json({
    prova: provaPublica(prova),
    questoes: gerandoAgora(id) ? [] : questoes.map(questaoPublica),
    correcao: prova.entrega && conteudo.resultados
      ? { respostas: conteudo.respostas ?? [], resultados: conteudo.resultados }
      : null,
  }, SEM_CACHE);
}

const acaoSchema = z.object({ acao: z.enum(["continuar", "parar"]) });

export async function POST(req: Request, contexto: Contexto) {
  const entrada = await entrarNoPreparo("prova-acao", 20, true);
  if (!entrada.ok) return entrada.resposta;
  const { id } = await contexto.params;
  const corpo = acaoSchema.safeParse(await corpoJson(req));
  if (!corpo.success) return invalido("Ação desconhecida.");
  const userId = entrada.userId;
  return operacaoDoUsuario(userId, async () => {
    if (await usuarioId() !== userId) return semSessao();
    const diario = await diarioAtual();
    const prova = (diario.preparoAtual().provasPessoais[userId] ?? []).find((item) => item.id === id);
    if (!prova) return naoEncontrado("Prova");
    if (corpo.data.acao === "parar") {
      pararGeracao(id);
      return Response.json({ prova: provaPublica(prova) });
    }
    if (prova.entrega) return falha(409, "CONFLITO", "Esta prova já foi entregue.");
    if (gerandoAgora(id)) return Response.json({ prova: provaPublica(prova) });
    if (gerandoDaPessoa(userId) > 0) return falha(409, "CONFLITO", "Espere a outra prova terminar de ser montada.");
    if (prova.prontas >= prova.tamanho) return Response.json({ prova: provaPublica(prova) });
    iniciarGeracao(userId, id);
    return Response.json({ prova: provaPublica({ ...prova, status: "gerando" }) });
  });
}

export async function DELETE(_req: Request, contexto: Contexto) {
  const entrada = await entrarNoPreparo("prova-apagar", 20, true);
  if (!entrada.ok) return entrada.resposta;
  const { id } = await contexto.params;
  const userId = entrada.userId;
  return operacaoDoUsuario(userId, async () => {
    if (await usuarioId() !== userId) return semSessao();
    const diario = await diarioAtual();
    if (!(diario.preparoAtual().provasPessoais[userId] ?? []).some((prova) => prova.id === id)) return naoEncontrado("Prova");
    pararGeracao(id);
    let achou = false;
    try {
      await diario.alterarPreparo((atual) => {
        const feito = comProvaPessoal(atual, userId, id, () => null);
        achou = feito.achou;
        return { preparo: feito.preparo, valor: undefined };
      });
    } catch {
      return falha(503, "INTERNO", "Não consegui apagar. Tente de novo.");
    }
    if (!achou) return naoEncontrado("Prova");
    await apagarConteudo(userId, id);
    return new Response(null, { status: 204 });
  });
}
