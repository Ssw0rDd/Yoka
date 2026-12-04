import { freioBloqueio } from "@/lib/api/bloqueio";
import { freioManutencao } from "@/lib/api/manutencao";
import { diarioAtual } from "@/lib/diario/arquivo";
import { corpoComTeto, falha, invalido, muitos, semSessao } from "@/lib/api/http";
import { usuarioId } from "@/lib/identidade/sessao";
import { permitir } from "@/lib/limite";
import { transcreverAudio } from "@/lib/voz/remoto";
import { ehCancelado } from "@/lib/tutor/cancelamento";
import { registrarVoz } from "@/lib/admin/uso";

const TETO_AUDIO = 4_000_000;
// Folga para os cabeçalhos do multipart.
const TETO_CORPO = TETO_AUDIO + 32_768;

// Transcreve um clipe de voz (multipart, campo audio). Só para planos com voz.
export async function POST(req: Request) {
  const userId = await usuarioId();
  if (!userId) return semSessao();
  const freio = await freioBloqueio(userId);
  if (freio) return freio;
  const manutencao = await freioManutencao(userId);
  if (manutencao) return manutencao;
  if (!(await diarioAtual()).planoDe(userId).voz) return muitos("A voz faz parte do plano Tutor.");
  if (!permitir(`voz-${userId}`, 10)) return muitos("Muitos clipes seguidos. Espere um minuto.");
  const limitado = await corpoComTeto(req, TETO_CORPO);
  if (!limitado) return falha(413, "PEDIDO_INVALIDO", "O clipe ficou grande demais. Fale até um minuto.");
  const corpo = await limitado.formData().catch(() => null);
  const arquivo = corpo?.get("audio");
  if (!(arquivo instanceof File)) return invalido("Não recebi o áudio.");
  if (arquivo.size > TETO_AUDIO) return falha(413, "PEDIDO_INVALIDO", "O clipe ficou grande demais. Fale até um minuto.");
  try {
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    const texto = await transcreverAudio(bytes, arquivo.type || "audio/webm", req.signal);
    // 499: a pessoa cancelou e não há para quem responder.
    if (req.signal.aborted) return new Response(null, { status: 499 });
    // Bloqueio e manutenção de novo: a transcrição pode ter levado segundos.
    const pausa = await freioBloqueio(userId);
    if (pausa) return pausa;
    const manutencaoAtual = await freioManutencao(userId);
    if (manutencaoAtual) return manutencaoAtual;
    await registrarVoz(userId, `transcrição: ${Math.ceil(arquivo.size / 1024)} KB`);
    return Response.json({ texto });
  } catch (erro) {
    if (ehCancelado(erro) || req.signal.aborted) return new Response(null, { status: 499 });
    const mensagem = erro instanceof Error ? erro.message : "";
    if (mensagem.includes("não está configurada") || mensagem.includes("Sem vendedor")) {
      return falha(503, "VOZ_INDISPONIVEL", "A voz não está configurada. Dá para escrever.");
    }
    if (mensagem.includes("vazia")) {
      return falha(422, "VOZ_INDISPONIVEL", "Não ouvi nada. Tente falar de novo.");
    }
    console.warn("[voz] transcrição:", mensagem.slice(0, 160));
    await registrarVoz(userId, "transcrição falhou");
    return falha(502, "VOZ_INDISPONIVEL", "A transcrição falhou. Tente falar de novo.");
  }
}
