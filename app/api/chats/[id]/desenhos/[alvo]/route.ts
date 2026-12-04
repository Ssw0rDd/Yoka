import { abrirChat } from "@/lib/api/chat";
import { comChatAtual } from "@/lib/api/editar-chat";
import { corpoJson, falha, invalido, muitos, naoEncontrado } from "@/lib/api/http";
import { alvoValido, tracosSchema } from "@/lib/desenho/validar";
import { permitir } from "@/lib/limite";

// Grava o desenho inteiro de um alvo. O cliente manda o estado atual depois de uma pausa,
// então a última gravação vence.
export async function PUT(req: Request, contexto: { params: Promise<{ id: string; alvo: string }> }) {
  const { id, alvo } = await contexto.params;
  const aberto = await abrirChat(id);
  if (!aberto.ok) return aberto.resposta;
  if (!permitir(`desenho-${aberto.userId}`, 120)) return muitos("Muitas gravações seguidas. Espere um pouco.");

  const tracos = tracosSchema.safeParse((await corpoJson(req) as { tracos?: unknown } | null)?.tracos);
  if (!tracos.success) return invalido("Desenho grande demais ou malformado.");

  return comChatAtual(aberto, async ({ userId, diario, chat }) => {
    if (!alvoValido(alvo, chat.provas)) return invalido("Esse desenho não pertence a este chat.");
    const anteriores = chat.desenhos[alvo];
    const desenhos = { ...chat.desenhos };
    // Lista vazia apaga o desenho do alvo.
    if (tracos.data.length === 0) delete desenhos[alvo];
    else desenhos[alvo] = tracos.data;
    chat.desenhos = desenhos;
    try {
      const salvo = await diario.confirmarEdicao(userId, chat, (atual) => {
        const restaurados = { ...atual.desenhos };
        if (anteriores) restaurados[alvo] = anteriores;
        else delete restaurados[alvo];
        atual.desenhos = restaurados;
      });
      if (!salvo) return naoEncontrado();
    } catch {
      return falha(503, "INTERNO", "Não consegui guardar o desenho. Tente de novo.");
    }
    return new Response(null, { status: 204 });
  });
}
