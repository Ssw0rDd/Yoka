import { exigirAdmin } from "@/lib/admin/acesso";
import { comPainelAtual } from "@/lib/admin/operacao";
import { corpoJson, falha, invalido, naoEncontrado } from "@/lib/api/http";
import { permitir } from "@/lib/limite";

// Recado da equipe para uma pessoa só, visível por 1 a 168 horas (24 se não vier prazo).
export async function POST(req: Request, contexto: { params: Promise<{ id: string }> }) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  if (!permitir(`admin-${acesso.userId}`, 30)) return invalido("Muitas ações seguidas. Espere um minuto.");
  const { id } = await contexto.params;
  const corpo = (await corpoJson(req)) as { texto?: unknown; horas?: unknown; nivel?: unknown } | null;
  const horas = typeof corpo?.horas === "number" ? corpo.horas : 24;
  if (horas < 1 || horas > 168) return invalido("O recado fica de 1 a 168 horas.");
  return comPainelAtual(acesso, async (atual) => {
    if (!atual.diario.pessoaExistente(id)) return naoEncontrado("Pessoa");
    const desfazer = atual.diario.prepararReversaoPainel();
    const recado = atual.diario.publicarRecado(id, String(corpo?.texto ?? ""), horas, corpo?.nivel, atual.userId);
    if (!recado) return invalido("Escreva o recado (4 a 140 letras).");
    try {
      await atual.diario.garantirGravado();
    } catch {
      desfazer();
      return falha(503, "INTERNO", "Não consegui guardar o recado.");
    }
    return Response.json({ recado });
  });
}
