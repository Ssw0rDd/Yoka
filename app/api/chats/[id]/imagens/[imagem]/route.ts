import { abrirChat } from "@/lib/api/chat";
import { naoEncontrado } from "@/lib/api/http";
import { idDeImagemValido, lerImagem } from "@/lib/diario/imagens";

export const dynamic = "force-dynamic";

type Contexto = { params: Promise<{ id: string; imagem: string }> };

// Imagem que o aluno mandou neste chat. Só o dono do chat vê; para os outros, e para imagem
// que não está numa mensagem deste chat, a resposta é 404 (como o resto da API).
export async function GET(_req: Request, contexto: Contexto) {
  const { id, imagem } = await contexto.params;
  if (!idDeImagemValido(imagem)) return naoEncontrado();
  const aberto = await abrirChat(id, "leitura");
  if (!aberto.ok) return aberto.resposta;
  if (!aberto.chat.messages.some((mensagem) => mensagem.imagem?.id === imagem)) return naoEncontrado();
  const bytes = await lerImagem(aberto.userId, imagem);
  if (!bytes) return naoEncontrado();
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/jpeg",
      // A imagem de um id nunca muda; fica só no navegador de quem está logado.
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    },
  });
}
