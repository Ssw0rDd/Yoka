import { z } from "zod";
import { abrirChat } from "@/lib/api/chat";
import { comChatAtual } from "@/lib/api/editar-chat";
import { corpoJson, falha, invalido, muitos, naoEncontrado } from "@/lib/api/http";
import { responderCartao } from "@/lib/cartoes/revisao";
import { paraCliente } from "@/lib/diario/diario";
import { permitir } from "@/lib/limite";

const respostaSchema = z.object({ resultado: z.enum(["acertei", "errei"]) });

// Registra se a pessoa acertou ou errou o cartão; errar volta o cartão para a primeira caixa.
export async function PATCH(req: Request, contexto: { params: Promise<{ id: string; cartaoId: string }> }) {
  const { id, cartaoId } = await contexto.params;
  const aberto = await abrirChat(id);
  if (!aberto.ok) return aberto.resposta;
  if (!permitir(`cartao-${aberto.userId}`, 120)) return muitos("Muitas respostas seguidas. Espere um pouco.");
  const resposta = respostaSchema.safeParse(await corpoJson(req));
  if (!resposta.success) return invalido("Diga se acertou ou errou o cartão.");
  return comChatAtual(aberto, async ({ userId, diario, chat }) => {
    const cartao = chat.cartoes.find((item) => item.id === cartaoId);
    if (!cartao) return naoEncontrado("Cartão");
    const atualizado = responderCartao(cartao, resposta.data.resultado, Date.now());
    chat.cartoes = chat.cartoes.map((item) => (item.id === cartaoId ? atualizado : item));
    try {
      const salvo = await diario.confirmarEdicao(userId, chat, (atual) => {
        // Se o disco falhar, só desfaz se ninguém trocou o cartão nesse meio-tempo (comparação por referência).
        atual.cartoes = atual.cartoes.map((item) => (item === atualizado ? cartao : item));
      });
      if (!salvo) return naoEncontrado();
    } catch {
      return falha(503, "INTERNO", "Não consegui guardar a revisão. Tente de novo.");
    }
    return Response.json({ chat: paraCliente(chat) });
  });
}
