import { z } from "zod";
import { abrirChat } from "@/lib/api/chat";

export const dynamic = "force-dynamic";
export const revalidate = 0;
import { corpoJson, falha, invalido, naoEncontrado, semSessao } from "@/lib/api/http";
import { paraCliente } from "@/lib/diario/diario";
import { apagarImagens, idsDeImagens } from "@/lib/diario/imagens";
import { comChatAtual } from "@/lib/api/editar-chat";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { usuarioId } from "@/lib/identidade/sessao";

type Contexto = { params: Promise<{ id: string }> };

// Abre só para leitura, então funciona durante a manutenção.
export async function GET(_req: Request, contexto: Contexto) {
  const aberto = await abrirChat((await contexto.params).id, "leitura");
  if (!aberto.ok) return aberto.resposta;
  return Response.json({ chat: paraCliente(aberto.chat) }, { headers: { "cache-control": "no-store" } });
}

const edicaoSchema = z.object({ title: z.string().trim().min(1).max(80) });

// Renomeia o chat. tituloManual impede o modelo de trocar o título depois.
export async function PATCH(req: Request, contexto: Contexto) {
  const aberto = await abrirChat((await contexto.params).id);
  if (!aberto.ok) return aberto.resposta;
  const edicao = edicaoSchema.safeParse(await corpoJson(req));
  if (!edicao.success) return invalido("O título precisa ter de 1 a 80 caracteres.");
  return comChatAtual(aberto, async ({ userId, diario, chat }) => {
    const tituloAntes = chat.title;
    const manualAntes = chat.tituloManual;
    const titulo = edicao.data.title.replace(/\s+/g, " ");
    chat.title = titulo;
    chat.tituloManual = true;
    try {
      const salvo = await diario.confirmarEdicao(userId, chat, (atual) => {
        // Só desfaz se ninguém renomeou de novo nesse meio-tempo.
        if (atual.title === titulo && atual.tituloManual === true) {
          atual.title = tituloAntes;
          atual.tituloManual = manualAntes;
        }
      });
      if (!salvo) return naoEncontrado();
    } catch {
      return falha(503, "INTERNO", "Não consegui guardar o nome do chat. Tente de novo.");
    }
    return Response.json({ chat: paraCliente(chat) });
  });
}

// Apaga o chat e só responde depois de gravado.
export async function DELETE(_req: Request, contexto: Contexto) {
  const id = (await contexto.params).id;
  const userId = await usuarioId();
  if (!userId) return semSessao();
  return operacaoDoUsuario(userId, async () => {
    const aberto = await abrirChat(id);
    if (!aberto.ok) return aberto.resposta;
    if (aberto.userId !== userId) return semSessao();
    // As imagens saem só depois que a exclusão do chat foi gravada.
    const imagens = idsDeImagens(aberto.chat);
    try {
      if (!await aberto.diario.apagarConfirmado(userId, aberto.chat.id)) return naoEncontrado();
    } catch {
      return falha(503, "INTERNO", "Não consegui guardar a exclusão do chat. Tente de novo.");
    }
    await apagarImagens(userId, imagens);
    return new Response(null, { status: 204 });
  });
}
