import { abrirChat } from "@/lib/api/chat";
import { naoEncontrado } from "@/lib/api/http";
import { idDeImagemValido, lerImagem } from "@/lib/diario/imagens";

export const dynamic = "force-dynamic";

type Contexto = { params: Promise<{ id: string; imagem: string }> };

export async function GET(req: Request, contexto: Contexto) {
  const { id, imagem } = await contexto.params;
  if (!idDeImagemValido(imagem)) return naoEncontrado();
  const aberto = await abrirChat(id, "leitura");
  if (!aberto.ok) return aberto.resposta;
  if (!aberto.chat.messages.some((mensagem) => mensagem.imagem?.id === imagem)) return naoEncontrado();
  const cabecalhos = {
    ETag: `"${imagem}"`,
    "Cache-Control": "private, no-cache",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": "inline",
  };
  const pedidas = (req.headers.get("if-none-match") ?? "").split(",").map((valor) => valor.trim().replace(/^W\//, ""));
  if (pedidas.includes(cabecalhos.ETag)) return new Response(null, { status: 304, headers: cabecalhos });
  const bytes = await lerImagem(aberto.userId, imagem);
  if (!bytes) return naoEncontrado();
  return new Response(new Uint8Array(bytes), { headers: { ...cabecalhos, "Content-Type": "image/jpeg" } });
}
