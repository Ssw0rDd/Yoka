import { z } from "zod";
import { corpoJson, falha, invalido, semSessao } from "@/lib/api/http";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { TIPOS_ITEM } from "@/lib/diario/preparo";
import { usuarioId } from "@/lib/identidade/sessao";
import { diaEmSaoPaulo } from "@/lib/planos/planos";
import { periodo } from "@/lib/preparo/calendario-rota";
import { MAX_DIAS_PROPOSTA } from "@/lib/preparo/calendario-ia";
import { comItens, limparItem, type ItemNovo } from "@/lib/preparo/pessoa";
import { entrarNoPreparo } from "@/lib/preparo/rota";

const corpoSchema = z.object({
  de: z.string(),
  ate: z.string(),
  substituir: z.boolean().optional(),
  itens: z.array(z.object({
    dia: z.string().max(10),
    materia: z.string().max(20).optional(),
    titulo: z.string().max(120),
    tipo: z.enum(TIPOS_ITEM as unknown as [string, ...string[]]),
    minutos: z.number().int().nullable().optional(),
  })).max(150),
});

export async function POST(req: Request) {
  const entrada = await entrarNoPreparo("calendario-lote", 10, true);
  if (!entrada.ok) return entrada.resposta;
  const corpo = corpoSchema.safeParse(await corpoJson(req));
  const faixa = corpo.success ? periodo(corpo.data.de, corpo.data.ate, MAX_DIAS_PROPOSTA) : null;
  if (!corpo.success || !faixa) return invalido();
  const userId = entrada.userId;
  return operacaoDoUsuario(userId, async () => {
    if (await usuarioId() !== userId) return semSessao();
    const diario = await diarioAtual();
    const hoje = diaEmSaoPaulo();
    const limpos = corpo.data.itens
      .filter((item) => item.dia >= faixa.de && item.dia <= faixa.ate)
      .map((item) => limparItem(item as ItemNovo, hoje))
      .filter((item): item is ItemNovo => typeof item !== "string");
    try {
      const feito = await diario.alterarPreparo((atual) => {
        const mudado = comItens(atual, userId, limpos, "yoka", corpo.data.substituir ? { substituirDaYokaEntre: faixa } : {});
        return { preparo: mudado.preparo, valor: mudado };
      });
      return Response.json({ criados: feito.criados.length, recusados: feito.recusados + (corpo.data.itens.length - limpos.length) });
    } catch {
      return falha(503, "INTERNO", "Não consegui aplicar o plano. Tente de novo.");
    }
  });
}
