import { exigirAdmin } from "@/lib/admin/acesso";
import { comPainelAtual } from "@/lib/admin/operacao";
import { corpoJson, falha, invalido } from "@/lib/api/http";
import { permitir } from "@/lib/limite";

export async function PUT(req: Request) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  if (!permitir(`admin-${acesso.userId}`, 30)) return invalido("Muitas ações seguidas. Espere um minuto.");
  const corpo = (await corpoJson(req)) as { tutorParaTodos?: unknown } | null;
  if (typeof corpo?.tutorParaTodos !== "boolean") return invalido("Diga se o Tutor fica liberado para todos.");
  const ligar = corpo.tutorParaTodos;
  return comPainelAtual(acesso, async (atual) => {
    const desfazer = atual.diario.prepararReversaoPainel();
    const liberacao = atual.diario.definirLiberacao(ligar, atual.userId);
    try {
      await atual.diario.garantirGravado();
    } catch {
      desfazer();
      return falha(503, "INTERNO", "Não consegui guardar a alteração.");
    }
    return Response.json({ liberacao });
  });
}
