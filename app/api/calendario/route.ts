import { z } from "zod";
import { corpoJson, falha, invalido, naoEncontrado, semSessao } from "@/lib/api/http";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { TIPOS_ITEM } from "@/lib/diario/preparo";
import { usuarioId } from "@/lib/identidade/sessao";
import { diaEmSaoPaulo } from "@/lib/planos/planos";
import { periodo } from "@/lib/preparo/calendario-rota";
import { comItemMudado, comItens, limparItem, semItem } from "@/lib/preparo/pessoa";
import { provasDaPessoa } from "@/lib/preparo/resumo";
import { entrarNoPreparo, SEM_CACHE } from "@/lib/preparo/rota";

export async function GET(req: Request) {
  const entrada = await entrarNoPreparo("calendario", 120);
  if (!entrada.ok) return entrada.resposta;
  const url = new URL(req.url);
  const faixa = periodo(url.searchParams.get("de"), url.searchParams.get("ate"));
  if (!faixa) return invalido("Período inválido.");
  const diario = await diarioAtual();
  const itens = (diario.preparoAtual().calendarios[entrada.userId] ?? []).filter((item) => item.dia >= faixa.de && item.dia <= faixa.ate);
  const provas = provasDaPessoa(diario, entrada.userId)
    .filter((prova) => prova.data && prova.data >= faixa.de && prova.data <= faixa.ate)
    .map((prova) => ({ dia: prova.data!, nome: prova.sigla, situacao: prova.situacao }));
  return Response.json({ hoje: diaEmSaoPaulo(), itens, provas, rotinaDias: diario.lerPerfil(entrada.userId).rotinaDias }, SEM_CACHE);
}

const itemSchema = z.object({
  dia: z.string().max(10),
  materia: z.string().max(20).optional(),
  titulo: z.string().max(120),
  tipo: z.enum(TIPOS_ITEM as unknown as [string, ...string[]]),
  minutos: z.number().int().nullable().optional(),
});

async function mudar<T>(userId: string, acao: (diario: Awaited<ReturnType<typeof diarioAtual>>) => Promise<T>) {
  return operacaoDoUsuario(userId, async () => {
    if (await usuarioId() !== userId) return semSessao();
    return acao(await diarioAtual());
  });
}

export async function POST(req: Request) {
  const entrada = await entrarNoPreparo("calendario-mudar", 60, true);
  if (!entrada.ok) return entrada.resposta;
  const corpo = itemSchema.safeParse(await corpoJson(req));
  if (!corpo.success) return invalido();
  const userId = entrada.userId;
  return mudar(userId, async (diario) => {
    const limpo = limparItem(corpo.data as Parameters<typeof limparItem>[0], diaEmSaoPaulo());
    if (typeof limpo === "string") return invalido(limpo);
    try {
      const criados = await diario.alterarPreparo((atual) => {
        const feito = comItens(atual, userId, [limpo], "pessoa");
        return { preparo: feito.preparo, valor: feito.criados };
      });
      if (!criados.length) return invalido("Esse dia já está cheio.");
      return Response.json({ item: criados[0] }, { status: 201 });
    } catch {
      return falha(503, "INTERNO", "Não consegui guardar. Tente de novo.");
    }
  });
}

const mudancaSchema = itemSchema.partial().extend({ id: z.string().max(40), feito: z.boolean().optional() });

export async function PATCH(req: Request) {
  const entrada = await entrarNoPreparo("calendario-mudar", 60, true);
  if (!entrada.ok) return entrada.resposta;
  const corpo = mudancaSchema.safeParse(await corpoJson(req));
  if (!corpo.success) return invalido();
  const userId = entrada.userId;
  const { id, ...mudanca } = corpo.data;
  return mudar(userId, async (diario) => {
    let erro: string | undefined;
    try {
      const item = await diario.alterarPreparo((atual) => {
        const feito = comItemMudado(atual, userId, id, mudanca as Parameters<typeof comItemMudado>[3], diaEmSaoPaulo());
        erro = feito.erro;
        return { preparo: feito.preparo, valor: feito.item };
      });
      if (!item) return erro === "Item não encontrado." ? naoEncontrado("Item") : invalido(erro);
      return Response.json({ item });
    } catch {
      return falha(503, "INTERNO", "Não consegui guardar. Tente de novo.");
    }
  });
}

export async function DELETE(req: Request) {
  const entrada = await entrarNoPreparo("calendario-mudar", 60, true);
  if (!entrada.ok) return entrada.resposta;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!id || id.length > 40) return invalido();
  const userId = entrada.userId;
  return mudar(userId, async (diario) => {
    try {
      const achou = await diario.alterarPreparo((atual) => {
        const feito = semItem(atual, userId, id);
        return { preparo: feito.preparo, valor: feito.achou };
      });
      return achou ? new Response(null, { status: 204 }) : naoEncontrado("Item");
    } catch {
      return falha(503, "INTERNO", "Não consegui apagar. Tente de novo.");
    }
  });
}
