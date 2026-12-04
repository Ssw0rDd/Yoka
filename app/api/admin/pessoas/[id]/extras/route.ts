import { exigirAdmin } from "@/lib/admin/acesso";
import { LIMITE_EXTRAS_POR_VEZ } from "@/lib/admin/nota";
import { comPainelAtual } from "@/lib/admin/operacao";
import { corpoJson, falha, invalido, naoEncontrado } from "@/lib/api/http";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { permitir } from "@/lib/limite";

// Perguntas extras só para hoje (dia de São Paulo), somadas à cota do plano.
export async function POST(req: Request, contexto: { params: Promise<{ id: string }> }) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  if (!permitir(`admin-${acesso.userId}`, 30)) return invalido("Muitas ações seguidas. Espere um minuto.");
  const { id } = await contexto.params;
  if (!id || id.length > 80) return invalido();
  const corpo = (await corpoJson(req)) as { quantidade?: unknown } | null;
  const quantidade = Number(corpo?.quantidade);
  if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > LIMITE_EXTRAS_POR_VEZ) {
    return invalido(`Dê de 1 a ${LIMITE_EXTRAS_POR_VEZ} perguntas extras por vez.`);
  }
  return comPainelAtual(acesso, async (atual) => operacaoDoUsuario(id, async () => {
    if (!atual.diario.pessoaExistente(id)) return naoEncontrado("Pessoa");
    const desfazer = atual.diario.prepararReversao(id);
    const erro = atual.diario.concederExtras(id, quantidade, atual.userId);
    if (erro) return invalido(erro);
    try {
      await atual.diario.garantirGravado();
    } catch {
      desfazer();
      return falha(503, "INTERNO", "Não consegui guardar as perguntas extras.");
    }
    return Response.json({
      extrasHoje: atual.diario.extrasHoje(id),
      pessoa: atual.diario.listarPessoas().find((item) => item.id === id) ?? null,
    });
  }));
}
