import { freioBloqueio } from "@/lib/api/bloqueio";
import { freioManutencao } from "@/lib/api/manutencao";
import { diarioAtual } from "@/lib/diario/arquivo";
import { corpoComTeto, corpoJson, falha, invalido, muitos, semSessao } from "@/lib/api/http";
import { usuarioId } from "@/lib/identidade/sessao";
import { permitir } from "@/lib/limite";
import { falarTexto } from "@/lib/voz/remoto";
import { falaComTeto, TETO_FALA } from "@/lib/voz/fala";
import { semExpressoes } from "@/lib/voz/expressao";
import { ehCancelado } from "@/lib/tutor/cancelamento";
import { registrarVoz } from "@/lib/admin/uso";

// A conversa por voz pede uma leitura por bloco da fala (blocosDaFala, até ~4 por resposta),
// para o primeiro áudio sair cedo. 45 por minuto cabem uns 10 turnos falados seguidos.
const LEITURAS_POR_MINUTO = 45;

// Lê em voz alta um trecho da resposta e devolve MP3. Só para planos com voz.
export async function POST(req: Request) {
  const userId = await usuarioId();
  if (!userId) return semSessao();
  const freio = await freioBloqueio(userId);
  if (freio) return freio;
  const manutencao = await freioManutencao(userId);
  if (manutencao) return manutencao;
  if (!(await diarioAtual()).planoDe(userId).voz) return muitos("A voz faz parte do plano Tutor.");
  if (!permitir(`fala-${userId}`, LEITURAS_POR_MINUTO)) return muitos("Muitas leituras seguidas. Espere um minuto.");
  const limitado = await corpoComTeto(req, 8_192);
  if (!limitado) return falha(413, "PEDIDO_INVALIDO", "O texto ficou grande demais.");
  const bruto = (await corpoJson(limitado)) as { texto?: unknown } | null;
  // O teto conta o que se ouve; as marcas de expressão não contam e nunca são partidas ao meio.
  const texto = typeof bruto?.texto === "string" ? falaComTeto(bruto.texto, TETO_FALA) : "";
  const visiveis = semExpressoes(texto).length;
  if (!visiveis) return invalido("Não há texto para ler.");
  try {
    const audio = await falarTexto(texto, req.signal);
    if (req.signal.aborted) return new Response(null, { status: 499 });
    // Bloqueio e manutenção de novo: a síntese pode ter levado segundos.
    const pausa = await freioBloqueio(userId);
    if (pausa) return pausa;
    const manutencaoAtual = await freioManutencao(userId);
    if (manutencaoAtual) return manutencaoAtual;
    await registrarVoz(userId, `leitura: ${visiveis} caracteres`);
    return new Response(audio, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (erro) {
    if (ehCancelado(erro) || req.signal.aborted) return new Response(null, { status: 499 });
    const mensagem = erro instanceof Error ? erro.message : "";
    if (mensagem.includes("não está configurada")) {
      return falha(503, "VOZ_INDISPONIVEL", "A voz não está configurada. Dá para ler na tela.");
    }
    await registrarVoz(userId, "leitura falhou");
    return falha(502, "VOZ_INDISPONIVEL", "A leitura falhou. Tente de novo.");
  }
}
