import { hostPublico, urlHttpsPublica } from "@/lib/rede/url";
import { freioBloqueio } from "@/lib/api/bloqueio";
import { usuarioId } from "@/lib/identidade/sessao";
import { falha, muitos, semSessao } from "@/lib/api/http";
import { permitir } from "@/lib/limite";

async function lerComTeto(resposta: Response, teto: number): Promise<Uint8Array | null> {
  const leitor = resposta.body?.getReader();
  if (!leitor) return new Uint8Array();
  const pedacos: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.byteLength;
    if (total > teto) {
      await leitor.cancel();
      return null;
    }
    pedacos.push(value);
  }
  const saida = new Uint8Array(total);
  let cursor = 0;
  for (const pedaco of pedacos) {
    saida.set(pedaco, cursor);
    cursor += pedaco.byteLength;
  }
  return saida;
}

const recusada = (status = 400) => falha(status, "IMAGEM_RECUSADA", "Imagem recusada.");

export async function GET(req: Request) {
  const userId = await usuarioId();
  if (!userId) return semSessao();
  const freio = await freioBloqueio(userId);
  if (freio) return freio;
  if (!permitir(`imagem-${userId}`, 60)) return muitos("Muitas imagens seguidas. Espere um minuto.");
  const src = new URL(req.url).searchParams.get("src") ?? "";
  const url = urlHttpsPublica(src);
  if (!url || !(await hostPublico(url))) return recusada();
  let resposta: Response;
  try {
    resposta = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    return recusada();
  }
  if (!resposta.ok || resposta.status >= 300) return recusada();
  const tipo = resposta.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
  if (!/^image\/(jpeg|png|webp|gif)$/.test(tipo)) return recusada(415);
  const anunciado = Number(resposta.headers.get("content-length") ?? 0);
  if (anunciado > 2_000_000) return recusada(413);
  const buffer = await lerComTeto(resposta, 2_000_000);
  if (!buffer) return recusada(413);
  return new Response(Buffer.from(buffer), {
    headers: {
      "Content-Type": tipo,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
