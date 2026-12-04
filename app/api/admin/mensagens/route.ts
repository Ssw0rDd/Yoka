import { exigirAdmin } from "@/lib/admin/acesso";
import { comPainelAtual } from "@/lib/admin/operacao";
import { corpoComTeto, falha, invalido, muitos } from "@/lib/api/http";
import { permitir } from "@/lib/limite";

// Troca as frases de espera de cada tipo de turno. Texto vazio volta ao padrão daquele tipo.
export async function PUT(req: Request) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  if (!permitir(`admin-${acesso.userId}`, 30)) return muitos("Muitas ações seguidas. Espere um minuto.");
  const limitado = await corpoComTeto(req, 4096);
  if (!limitado) return falha(413, "PEDIDO_INVALIDO", "As mensagens ficaram grandes demais.");
  const mensagens = await limitado.json().catch(() => null);
  return comPainelAtual(acesso, async (atual) => {
    const desfazer = atual.diario.prepararReversaoPainel();
    if (!atual.diario.definirMensagensEspera(mensagens, atual.userId)) {
      return invalido("Use mensagens curtas de 4 a 90 caracteres, sem HTML.");
    }
    try {
      await atual.diario.garantirGravado();
    } catch {
      desfazer();
      return falha(503, "INTERNO", "Não consegui guardar a alteração.");
    }
    return Response.json({ mensagensEspera: atual.diario.mensagensEsperaAtuais() });
  });
}
