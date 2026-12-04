import { exigirAdmin } from "@/lib/admin/acesso";
import { comPainelAtual } from "@/lib/admin/operacao";
import { falha, invalido, naoEncontrado } from "@/lib/api/http";
import { permitir } from "@/lib/limite";

// Derruba as sessões abertas da pessoa: sobe a época e todo token antigo deixa de valer.
export async function POST(_req: Request, contexto: { params: Promise<{ id: string }> }) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  if (!permitir(`admin-${acesso.userId}`, 30)) return invalido("Muitas ações seguidas. Espere um minuto.");
  const { id } = await contexto.params;
  return comPainelAtual(acesso, async (atual) => {
    if (!atual.diario.pessoaExistente(id)) return naoEncontrado("Pessoa");
    if (id === atual.userId) return invalido("Você não encerra a própria sessão por aqui.");
    const desfazer = atual.diario.prepararReversaoPainel();
    const epocaAntes = atual.diario.epocaSessao(id);
    if (!atual.diario.revogarSessao(id, atual.userId)) {
      return invalido("Não deu para encerrar a sessão.");
    }
    try {
      await atual.diario.garantirGravado();
    } catch {
      desfazer();
      return falha(503, "INTERNO", "Não consegui encerrar a sessão.");
    }
    return Response.json({ epoca: epocaAntes + 1 });
  });
}
