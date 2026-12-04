import { z } from "zod";
import { abrirChat } from "@/lib/api/chat";
import { comChatAtual } from "@/lib/api/editar-chat";
import { corpoJson, falha, invalido, muitos, naoEncontrado } from "@/lib/api/http";
import { permitir } from "@/lib/limite";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { avancarSala, estadoDaSala, gabaritoDaSala, gravarSala, salaAtiva } from "@/lib/desafio/sala";
import { origemDoPedido } from "@/lib/prova/pedido";

type Contexto = { params: Promise<{ id: string; desafioId: string }> };
const comando = z.object({
  acao: z.enum(["iniciar", "revelar", "proxima", "encerrar"]),
  revisao: z.number().int().min(0),
});

// Abre a sala ao vivo do desafio (link /d/<código>). Se já existe uma, devolve a mesma.
export async function POST(req: Request, contexto: Contexto) {
  const { id, desafioId } = await contexto.params;
  const aberto = await abrirChat(id);
  if (!aberto.ok) return aberto.resposta;
  if (!permitir(`desafio-sala-${aberto.userId}`, 10)) return muitos("Muitas salas seguidas. Espere um minuto.");
  return comChatAtual(aberto, async ({ userId, diario, chat }) => {
    const desafio = (chat.desafios ?? []).find((item) => item.id === desafioId);
    if (!desafio) return naoEncontrado("Desafio");
    const gabarito = gabaritoDaSala(chat, desafioId);
    if (!gabarito) return invalido("Gere o desafio de novo antes de abrir a sala.");
    const existente = salaAtiva(chat, desafioId);
    const sala = existente ?? gravarSala(chat, desafioId, gabarito);
    // Sala que já existia não precisa gravar de novo; o desfazer tira só a sala nova.
    if (!existente) {
      try {
        const salvo = await diario.confirmarEdicao(userId, chat, (atual) => {
          atual.desafioSalas = (atual.desafioSalas ?? []).filter((item) => item.hash !== sala.hash);
        });
        if (!salvo) return naoEncontrado();
      } catch {
        return falha(503, "INTERNO", "Não consegui guardar a sala. Tente de novo.");
      }
    }
    const origem = origemDoPedido(req);
    return Response.json({
      codigo: sala.codigo,
      url: origem ? `${origem}/d/${sala.codigo}` : `/d/${sala.codigo}`,
      estado: estadoDaSala(sala),
    });
  });
}

// Sala atual do desafio, se houver, para o dono do chat acompanhar.
export async function GET(_req: Request, contexto: Contexto) {
  const { id, desafioId } = await contexto.params;
  const aberto = await abrirChat(id, "leitura");
  if (!aberto.ok) return aberto.resposta;
  return operacaoDoUsuario(aberto.userId, async () => {
    const atual = await abrirChat(id, "leitura");
    if (!atual.ok) return atual.resposta;
    const desafio = (atual.chat.desafios ?? []).find((item) => item.id === desafioId);
    if (!desafio) return naoEncontrado("Desafio");
    const sala = salaAtiva(atual.chat, desafioId);
    if (!sala) return Response.json({ codigo: null, url: null, estado: null });
    return Response.json({ codigo: sala.codigo, url: `/d/${sala.codigo}`, estado: estadoDaSala(sala) }, { headers: { "Cache-Control": "no-store" } });
  });
}

// Conduz a sala: iniciar, revelar, próxima, encerrar. revisao barra comando vindo de uma tela desatualizada.
export async function PATCH(req: Request, contexto: Contexto) {
  const { id, desafioId } = await contexto.params;
  const aberto = await abrirChat(id);
  if (!aberto.ok) return aberto.resposta;
  const corpo = comando.safeParse(await corpoJson(req));
  if (!corpo.success) return invalido("Ação de sala inválida.");
  if (!permitir(`desafio-sala-controle-${aberto.userId}`, 30)) return muitos("Muitas ações seguidas. Espere um minuto.");
  return comChatAtual(aberto, async ({ userId, diario, chat }) => {
    if (!(chat.desafios ?? []).some((item) => item.id === desafioId)) return naoEncontrado("Desafio");
    const sala = salaAtiva(chat, desafioId);
    if (!sala) return naoEncontrado("Sala");
    const anterior = structuredClone(sala);
    if (!avancarSala(sala, corpo.data.acao, corpo.data.revisao)) {
      return falha(409, "CONFLITO", "A sala mudou. Atualize para continuar.");
    }
    try {
      const salvo = await diario.confirmarEdicao(userId, chat, (gravado) => {
        const indiceSala = (gravado.desafioSalas ?? []).findIndex((item) => item.desafioId === desafioId);
        if (indiceSala >= 0) gravado.desafioSalas![indiceSala] = anterior;
      });
      if (!salvo) return naoEncontrado("Sala");
    } catch {
      return falha(503, "INTERNO", "Não consegui atualizar a sala. Tente de novo.");
    }
    return Response.json({ estado: estadoDaSala(sala) }, { headers: { "Cache-Control": "no-store" } });
  });
}
