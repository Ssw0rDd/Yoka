import { abrirChat } from "@/lib/api/chat";
import { comChatAtual } from "@/lib/api/editar-chat";
import { falha, invalido, muitos, naoEncontrado } from "@/lib/api/http";
import { permitir } from "@/lib/limite";
import { gabaritoParaCompartilhar } from "@/lib/prova/gabarito";
import { gravarLink, linkAtivo, linkVigente, prazoDoLink, resumoDasTentativas, revogarLink } from "@/lib/prova/link";
import { origemDoPedido } from "@/lib/prova/pedido";
import { novoTokenProva } from "@/lib/prova/token";

type Contexto = { params: Promise<{ id: string; provaId: string }> };

// Situação do link mais recente e as tentativas de todos os links que a prova já teve.
export async function GET(_req: Request, contexto: Contexto) {
  const { id, provaId } = await contexto.params;
  const aberto = await abrirChat(id, "leitura");
  if (!aberto.ok) return aberto.resposta;
  const prova = aberto.chat.provas.find((item) => item.id === provaId);
  if (!prova) return naoEncontrado("Prova");
  const links = (aberto.chat.provaLinks ?? []).filter((item) => item.provaId === provaId);
  const link = links.at(-1);
  if (!link) return Response.json({ ativo: false, tentativas: [] });
  const tentativas = Array.from(new Map(links.flatMap(resumoDasTentativas).map((item) => [item.id, item])).values())
    .sort((a, b) => a.quando.localeCompare(b.quando));
  return Response.json({ ativo: linkVigente(link), criadoEm: link.criadoEm, expiraEm: prazoDoLink(link), tentativas });
}

// Cria um link público novo e fecha os anteriores. O token só aparece nesta resposta; o diário guarda o hash.
export async function POST(req: Request, contexto: Contexto) {
  const { id, provaId } = await contexto.params;
  const aberto = await abrirChat(id);
  if (!aberto.ok) return aberto.resposta;
  if (!permitir(`prova-link-${aberto.userId}`, 10)) return muitos("Muitos links seguidos. Espere um minuto.");
  return comChatAtual(aberto, async ({ userId, diario, chat }) => {
    const prova = chat.provas.find((item) => item.id === provaId);
    if (!prova) return naoEncontrado("Prova");
    if (prova.ambiguas?.length) return invalido("Revise as questões marcadas como ambíguas antes de compartilhar.");
    const gabarito = gabaritoParaCompartilhar(chat, provaId);
    if (!gabarito) return invalido("Corrija a prova ou gere de novo antes de criar o link.");
    const { token, hash } = novoTokenProva();
    const anteriores = [...(chat.provaLinks ?? [])];
    // gravarLink revoga os links antigos no próprio objeto; o estado fica guardado para desfazer.
    const estados = anteriores.map((item) => item.revogado);
    const link = gravarLink(chat, provaId, hash, gabarito);
    try {
      const salvo = await diario.confirmarEdicao(userId, chat, (atual) => {
        atual.provaLinks = anteriores;
        anteriores.forEach((item, indice) => { item.revogado = estados[indice]!; });
      });
      if (!salvo) return naoEncontrado();
    } catch {
      return falha(503, "INTERNO", "Não consegui guardar o link. Tente de novo.");
    }
    const origem = origemDoPedido(req);
    return Response.json({ url: `${origem}/p/${token}`, expiraEm: prazoDoLink(link), tentativas: resumoDasTentativas(link) });
  });
}

// Revoga o link ativo da prova.
export async function DELETE(_req: Request, contexto: Contexto) {
  const { id, provaId } = await contexto.params;
  const aberto = await abrirChat(id);
  if (!aberto.ok) return aberto.resposta;
  if (!permitir(`prova-link-${aberto.userId}`, 20)) return muitos("Muitas alterações seguidas. Espere um minuto.");
  return comChatAtual(aberto, async ({ userId, diario, chat }) => {
    const ativo = linkAtivo(chat, provaId);
    if (!ativo || !revogarLink(chat, provaId)) return naoEncontrado("Link");
    try {
      const salvo = await diario.confirmarEdicao(userId, chat, (atual) => {
        const link = (atual.provaLinks ?? []).find((item) => item.hash === ativo.hash);
        if (link) link.revogado = false;
      });
      if (!salvo) return naoEncontrado();
    } catch {
      return falha(503, "INTERNO", "Não consegui revogar o link. Tente de novo.");
    }
    return new Response(null, { status: 204 });
  });
}
