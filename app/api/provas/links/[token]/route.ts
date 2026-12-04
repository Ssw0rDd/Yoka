import { z } from "zod";
import { corpoJson, falha, invalido, muitos, naoEncontrado } from "@/lib/api/http";
import { freioManutencaoPublica } from "@/lib/api/manutencao";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { permitir } from "@/lib/limite";
import { corrigirSemModelo, itensPublicos } from "@/lib/prova/corrigir";
import { linkVigente, registrarTentativa } from "@/lib/prova/link";
import { ipDoPedido } from "@/lib/prova/pedido";
import { hashDoToken, tokenLimpo } from "@/lib/prova/token";

const entrega = z.object({
  respostas: z
    .array(
      z.object({
        id: z.string().min(1).max(32),
        key: z.string().max(2).optional(),
        text: z.string().max(2000).optional(),
      }),
    )
    .max(20),
});

type Contexto = { params: Promise<{ token: string }> };

// Prova compartilhada, sem sessão: devolve os enunciados sem o gabarito.
export async function GET(req: Request, contexto: Contexto) {
  const token = tokenLimpo((await contexto.params).token);
  if (!token) return naoEncontrado("Prova");
  const ip = ipDoPedido(req);
  // Limite por IP e por token, para não varrer tokens nem martelar um só.
  if (!permitir(`prova-ip-${ip}`, 40) || !permitir(`prova-token-${token.slice(0, 16)}`, 40)) {
    return muitos("Muitas tentativas. Espere um minuto.");
  }
  const diario = await diarioAtual();
  const achado = diario.acharLinkProva(hashDoToken(token));
  if (!achado) return naoEncontrado("Prova");
  const { chat, link } = achado;
  if (!linkVigente(link)) return naoEncontrado("Prova");
  const prova = chat.provas.find((item) => item.id === link.provaId);
  return Response.json({
    titulo: chat.memory.subject,
    createdAt: prova?.createdAt ?? link.criadoEm,
    items: itensPublicos(link.gabarito),
    aberta: link.tentativas.length < link.teto,
  });
}

// Entrega pública: corrige sem modelo, contra o gabarito guardado no link.
export async function POST(req: Request, contexto: Contexto) {
  const manutencao = await freioManutencaoPublica();
  if (manutencao) return manutencao;
  const token = tokenLimpo((await contexto.params).token);
  if (!token) return naoEncontrado("Prova");
  const ip = ipDoPedido(req);
  if (!permitir(`prova-ip-${ip}`, 20) || !permitir(`prova-entrega-${token.slice(0, 16)}`, 12)) {
    return muitos("Muitas entregas. Espere um minuto.");
  }
  const corpo = entrega.safeParse(await corpoJson(req));
  if (!corpo.success) return invalido("Entregue as respostas da prova.");
  const hash = hashDoToken(token);
  const diario = await diarioAtual();
  const primeiro = diario.acharLinkProva(hash);
  if (!primeiro) return naoEncontrado("Prova");
  // Entra na fila do dono do chat, como qualquer edição dele.
  return operacaoDoUsuario(primeiro.chat.userId, async () => {
    const manutencaoAtual = await freioManutencaoPublica();
    if (manutencaoAtual) return manutencaoAtual;
    const atual = (await diarioAtual()).acharLinkProva(hash);
    if (!atual) return naoEncontrado("Prova");
    const { chat, link } = atual;
    if (!linkVigente(link)) return naoEncontrado("Prova");
    const { resultados, score } = corrigirSemModelo(link.gabarito, corpo.data.respostas);
    // A correção devolve o gabarito; entrega em branco viraria um jeito fácil de pegar as respostas.
    if (resultados.some((item) => item.status === "branco")) return invalido("Responda todas as questões antes de entregar.");
    const tentativa = registrarTentativa(link, score);
    if (tentativa === "cheio") return muitos("Esta prova já fechou.");
    try {
      const salvo = await diario.confirmarEdicao(chat.userId, chat, (gravado) => {
        const alvo = (gravado.provaLinks ?? []).find((item) => item.hash === hash);
        if (alvo) alvo.tentativas = alvo.tentativas.filter((item) => item.id !== tentativa.id);
      });
      if (!salvo) return naoEncontrado("Prova");
    } catch {
      return falha(503, "INTERNO", "Não consegui guardar a tentativa. Tente de novo.");
    }
    return Response.json({ score, itens: link.gabarito.length, resultados });
  });
}
