import { exigirAdmin } from "@/lib/admin/acesso";
import { LIMITE_NOTA, textoDaNota } from "@/lib/admin/nota";
import { comPainelAtual } from "@/lib/admin/operacao";
import { corpoJson, falha, invalido, naoEncontrado } from "@/lib/api/http";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { permitir } from "@/lib/limite";

// Nota interna da equipe sobre a pessoa. Texto vazio apaga. Nunca aparece para a própria pessoa.
export async function PUT(req: Request, contexto: { params: Promise<{ id: string }> }) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  if (!permitir(`admin-${acesso.userId}`, 30)) return invalido("Muitas ações seguidas. Espere um minuto.");
  const { id } = await contexto.params;
  if (!id || id.length > 80) return invalido();
  const corpo = (await corpoJson(req)) as { texto?: unknown } | null;
  const texto = textoDaNota(corpo?.texto);
  if (texto === null) return invalido(`A nota tem até ${LIMITE_NOTA} caracteres.`);
  return comPainelAtual(acesso, async (atual) => operacaoDoUsuario(id, async () => {
    if (!atual.diario.pessoaExistente(id)) return naoEncontrado("Pessoa");
    const desfazer = atual.diario.prepararReversao(id);
    const nota = atual.diario.definirNota(id, texto, atual.userId);
    try {
      await atual.diario.garantirGravado();
    } catch {
      desfazer();
      return falha(503, "INTERNO", "Não consegui guardar a nota.");
    }
    return Response.json({ nota });
  }));
}
