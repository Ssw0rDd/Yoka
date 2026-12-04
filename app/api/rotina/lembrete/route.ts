import { freioBloqueio } from "@/lib/api/bloqueio";
import { freioManutencao } from "@/lib/api/manutencao";
import { falha, muitos, semSessao } from "@/lib/api/http";
import { usuarioId } from "@/lib/identidade/sessao";
import { permitir } from "@/lib/limite";
import { processarLembrete } from "@/lib/rotina/processar";

// Tenta mandar agora o lembrete de estudo por e-mail. Se as regras da rotina não deixarem, responde enviado: false.
export async function POST() {
  const userId = await usuarioId();
  if (!userId) return semSessao();
  const manutencao = await freioManutencao(userId);
  if (manutencao) return manutencao;
  const freio = await freioBloqueio(userId);
  if (freio) return freio;
  if (!permitir(`rotina-mail-${userId}`, 4)) return muitos("Muitos recados seguidos. Espere um pouco.");
  try {
    // Confere a sessão de novo dentro da fila, porque o pedido pode ter esperado atrás de um logout ou exclusão.
    const resultado = await processarLembrete(userId, async () => await usuarioId() === userId);
    return Response.json({ enviado: resultado === "enviado" });
  } catch {
    return falha(503, "INTERNO", "Não consegui guardar o recado. Tente de novo.");
  }
}
