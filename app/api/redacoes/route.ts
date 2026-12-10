import { z } from "zod";
import { detalheDeUso } from "@/lib/admin/log";
import { corpoJson, falha, invalido } from "@/lib/api/http";
import { diarioAtual } from "@/lib/diario/arquivo";
import { diaEmSaoPaulo } from "@/lib/planos/planos";
import { comPergunta } from "@/lib/preparo/cota";
import { pedirJson } from "@/lib/preparo/modelo";
import { comRedacao } from "@/lib/preparo/pessoa";
import { PROMPT_REDACAO } from "@/lib/preparo/prompts";
import { entrarNoPreparo, SEM_CACHE } from "@/lib/preparo/rota";
import { correcaoSchema, linhasEstimadas, MAX_CARACTERES, MIN_CARACTERES, montarRedacao, pedidoDaCorrecao, textoDaRedacao } from "@/lib/redacao/corrigir";
import { garantirTemaDaSemana, normalizarTitulo, temaVigente } from "@/lib/redacao/tema-semana";
import type { DiarioArquivo } from "@/lib/diario/arquivo";
import { paraCliente } from "@/lib/diario/diario";
import type { Redacao } from "@/lib/diario/preparo";
import { mensagensDaRedacao } from "@/lib/redacao/no-chat";

async function guardarNoChat(diario: DiarioArquivo, userId: string, chatId: string, redacao: Redacao) {
  const chat = diario.ler(userId, chatId);
  if (!chat) return null;
  const novas = mensagensDaRedacao(redacao);
  const ids = new Set(novas.map((mensagem) => mensagem.id));
  chat.messages = [...chat.messages, ...novas];
  try {
    await diario.confirmarEdicao(userId, chat, (atual) => {
      atual.messages = atual.messages.filter((mensagem) => !ids.has(mensagem.id));
    });
    return paraCliente(chat);
  } catch {
    return null;
  }
}

export async function GET() {
  const entrada = await entrarNoPreparo("redacoes", 60);
  if (!entrada.ok) return entrada.resposta;
  const diario = await diarioAtual();
  const agora = Date.now();
  void garantirTemaDaSemana(diario, agora);
  const preparo = diario.preparoAtual();
  const vigente = temaVigente(preparo, agora);
  return Response.json({
    semana: { inicio: vigente.semana, dias: vigente.dias, trocaEm: vigente.trocaEm },
    tema: vigente.tema,
    gerandoTema: vigente.gerando,
    redacoes: [...(preparo.redacoes[entrada.userId] ?? [])].reverse(),
  }, SEM_CACHE);
}

const corpoSchema = z.object({ tema: z.string().min(5).max(200), texto: z.string().max(MAX_CARACTERES + 2000), chatId: z.string().max(80).optional() });

export async function POST(req: Request) {
  const entrada = await entrarNoPreparo("redacao", 6, true);
  if (!entrada.ok) return entrada.resposta;
  const corpo = corpoSchema.safeParse(await corpoJson(req));
  if (!corpo.success) return invalido("Escreva o tema e o texto da redação.");
  const tema = corpo.data.tema.replace(/\s+/g, " ").trim();
  const texto = textoDaRedacao(corpo.data.texto);
  if (texto.length < MIN_CARACTERES || linhasEstimadas(texto) < 7) {
    return invalido("A redação precisa de pelo menos 7 linhas para ser corrigida.");
  }
  const userId = entrada.userId;
  return comPergunta(userId, {
    ocupado: "Já estou corrigindo uma redação. Espere terminar.",
    mensagemFalha: "Não consegui corrigir agora. Tente de novo em instantes.",
    montar: (diario) => {
      const vigente = temaVigente(diario.preparoAtual());
      return vigente.tema && normalizarTitulo(vigente.tema.titulo) === normalizarTitulo(tema) ? vigente.semana : null;
    },
    pedir: async (semana, diario) => {
      const bruto = await pedirJson("redacao", PROMPT_REDACAO, pedidoDaCorrecao(tema, texto), correcaoSchema, {
        signal: req.signal,
        prioridade: diario.planoDe(userId).prioridade,
        registrar: (uso) => diario.registrarLog("modelo", detalheDeUso(uso), userId),
      });
      return { ...montarRedacao(tema, texto, bruto), ...(semana ? { semana } : {}) };
    },
    responder: async (redacao, _semana, diario) => {
      try {
        await diario.alterarPreparo((atual) => ({ preparo: comRedacao(atual, userId, redacao, diaEmSaoPaulo()), valor: undefined }));
      } catch {
        diario.devolverPergunta(userId);
        return falha(503, "INTERNO", "Corrigi, mas não consegui guardar. Tente de novo.");
      }
      const chat = corpo.data.chatId ? await guardarNoChat(diario, userId, corpo.data.chatId, redacao) : null;
      return Response.json({ redacao, chat }, { status: 201 });
    },
  });
}
