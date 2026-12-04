import { z } from "zod";
import { abrirChat } from "@/lib/api/chat";
import { comChatAtual } from "@/lib/api/editar-chat";
import { corpoJson, falha, invalido, muitos, naoEncontrado } from "@/lib/api/http";
import { paraCliente } from "@/lib/diario/diario";
import { permitir } from "@/lib/limite";
import { turnosEmAndamento } from "@/lib/tutor/turnos-ativos";

const schema = z.object({
  revisao: z.number().int().min(0).max(1_000_000),
  itens: z.array(z.object({
    id: z.string().min(1).max(80),
    enunciado: z.string().trim().min(1).max(2_000).optional(),
    ambigua: z.boolean().optional(),
  }).strict().refine((item) => item.enunciado !== undefined || item.ambigua !== undefined)).min(1).max(8),
}).strict();

// Edita enunciados e marca ou desmarca questões ambíguas de uma prova que ainda não foi aplicada.
export async function PATCH(req: Request, contexto: { params: Promise<{ id: string; provaId: string }> }) {
  const { id, provaId } = await contexto.params;
  const aberto = await abrirChat(id);
  if (!aberto.ok) return aberto.resposta;
  if (!permitir(`revisao-prova-${aberto.userId}`, 30)) return muitos("Espere um pouco antes de revisar novamente.");
  const pedido = schema.safeParse(await corpoJson(req));
  if (!pedido.success) return invalido("Informe a revisão e as questões a revisar.");
  return comChatAtual(aberto, async ({ userId, diario, chat }) => {
    const prova = chat.provas.find((item) => item.id === provaId);
    if (!prova) return naoEncontrado("Prova");
    const exam = chat.exam;
    // Recusa se há turno rodando, se a revisão não é a que o cliente viu, se já há respostas ou link compartilhado.
    if (turnosEmAndamento.has(`${userId}:${id}`) ||
        (prova.revisao ?? 0) !== pedido.data.revisao || prova.respostas !== null ||
        prova.resultados !== null || (chat.provaLinks ?? []).some((item) => item.provaId === provaId) ||
        exam?.provaId !== provaId) {
      return falha(409, "CONFLITO", "A prova está em uso, já foi aplicada ou mudou. Recarregue antes de revisar.");
    }
    const ids = new Set(pedido.data.itens.map((item) => item.id));
    if (ids.size !== pedido.data.itens.length || pedido.data.itens.some((item) =>
      !prova.items.some((questao) => questao.id === item.id) || !exam.items.some((questao) => questao.id === item.id))) {
      return invalido("Questões inválidas para esta prova.");
    }
    const alteracoes = new Map(pedido.data.itens.map((item) => [item.id, item]));
    const ambiguas = new Set(prova.ambiguas ?? []);
    for (const item of pedido.data.itens) {
      if (item.ambigua === true) ambiguas.add(item.id);
      if (item.ambigua === false) ambiguas.delete(item.id);
    }
    const revisada = { ...prova, revisao: (prova.revisao ?? 0) + 1, ambiguas: [...ambiguas],
      items: prova.items.map((item) => ({ ...item, stem: alteracoes.get(item.id)?.enunciado ?? item.stem })) };
    const provasAntes = chat.provas;
    const mensagensAntes = chat.messages;
    chat.provas = chat.provas.map((item) => item === prova ? revisada : item);
    chat.exam = { ...exam, items: exam.items.map((item) => ({ ...item, stem: alteracoes.get(item.id)?.enunciado ?? item.stem })) };
    // A mensagem que gerou a prova guarda uma cópia das questões; atualiza junto.
    chat.messages = chat.messages.map((mensagem) => mensagem.turn?.provaId === provaId && mensagem.turn.exam
      ? { ...mensagem, turn: { ...mensagem.turn, exam: revisada.items } } : mensagem);
    // Ocupa a vaga de turno do chat enquanto grava, para nenhum turno novo pegar a prova pela metade.
    let liberar!: () => void;
    const terminou = new Promise<void>((resolver) => { liberar = resolver; });
    turnosEmAndamento.set(`${userId}:${id}`, { signal: new AbortController().signal, terminou });
    try {
      const salvo = await diario.confirmarEdicao(userId, chat, (atual) => {
        atual.provas = provasAntes;
        atual.exam = exam;
        atual.messages = mensagensAntes;
      });
      if (!salvo) return naoEncontrado();
    } catch {
      return falha(503, "INTERNO", "Não consegui guardar a revisão. Tente de novo.");
    } finally {
      turnosEmAndamento.delete(`${userId}:${id}`);
      liberar();
    }
    return Response.json({ chat: paraCliente(chat) });
  });
}
