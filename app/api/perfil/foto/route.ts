import { diarioAtual } from "@/lib/diario/arquivo";
import { apagarFoto, gravarFoto, lerFoto, tipoDaFoto } from "@/lib/diario/foto";
import { freioBloqueio } from "@/lib/api/bloqueio";
import { freioManutencao } from "@/lib/api/manutencao";
import { corpoComTeto, falha, muitos, semSessao } from "@/lib/api/http";
import { usuarioId } from "@/lib/identidade/sessao";
import { permitir } from "@/lib/limite";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";

const TETO = 1_500_000;
// Folga para os cabeçalhos do multipart.
const TETO_CORPO = TETO + 32_768;

export async function GET() {
  const userId = await usuarioId();
  if (!userId) return semSessao();
  const freio = await freioBloqueio(userId);
  if (freio) return freio;
  const diario = await diarioAtual();
  if (!diario.lerPerfil(userId).temFoto) return falha(404, "NAO_ENCONTRADO", "Sem foto de perfil.");
  const foto = await lerFoto(userId);
  if (!foto) return falha(404, "NAO_ENCONTRADO", "Sem foto de perfil.");
  return new Response(new Uint8Array(foto.bytes), {
    headers: {
      "Content-Type": foto.tipo,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

// Troca a foto de perfil (multipart, campo foto, até 1,5 MB).
export async function POST(req: Request) {
  const userId = await usuarioId();
  if (!userId) return semSessao();
  const freio = await freioBloqueio(userId);
  if (freio) return freio;
  const manutencao = await freioManutencao(userId);
  if (manutencao) return manutencao;
  if (!permitir(`foto-${userId}`, 10)) return muitos("Muitas fotos seguidas. Espere um pouco.");
  const limitado = await corpoComTeto(req, TETO_CORPO);
  if (!limitado) return falha(413, "PEDIDO_INVALIDO", "A imagem ficou grande demais.");
  const corpo = await limitado.formData().catch(() => null);
  const arquivo = corpo?.get("foto");
  if (!(arquivo instanceof File)) return falha(400, "PEDIDO_INVALIDO", "Não recebi a imagem.");
  if (arquivo.size > TETO) return falha(413, "PEDIDO_INVALIDO", "A imagem ficou grande demais.");
  const bytes = Buffer.from(await arquivo.arrayBuffer());
  // Confere a assinatura dos bytes, não o tipo que o navegador declarou.
  if (!tipoDaFoto(bytes)) {
    return falha(400, "PEDIDO_INVALIDO", "Use uma foto JPEG, PNG ou WebP.");
  }
  return operacaoDoUsuario(userId, async () => {
    if (await usuarioId() !== userId) return semSessao();
    const manutencaoAtual = await freioManutencao(userId);
    if (manutencaoAtual) return manutencaoAtual;
    const diario = await diarioAtual();
    const perfil = diario.lerPerfil(userId);
    const anterior = perfil.temFoto ? await lerFoto(userId) : null;
    try {
      await gravarFoto(userId, bytes);
      await diario.gravarPerfilConfirmado(userId, { ...perfil, temFoto: true });
    } catch {
      try {
        // Volta a foto anterior, ou apaga a nova, para arquivo e perfil não divergirem.
        if (anterior) await gravarFoto(userId, anterior.bytes);
        else await apagarFoto(userId);
      } catch { /* A resposta informa que a foto não foi confirmada. */ }
      return falha(503, "INTERNO", "Não consegui guardar a foto. Tente de novo.");
    }
    return Response.json({ perfil: { ...perfil, temFoto: true } });
  });
}
