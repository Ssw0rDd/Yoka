import { falha, muitos } from "@/lib/api/http";
import type { DiarioArquivo } from "@/lib/diario/arquivo";
import { SemModelo } from "./modelo";

export async function comPergunta(
  diario: DiarioArquivo,
  userId: string,
  pedido: () => Promise<Response>,
  mensagemFalha: string,
): Promise<Response> {
  if (!diario.reservarPergunta(userId)) {
    return muitos(`Suas ${diario.tetoDoDia(userId)} perguntas de hoje acabaram. Amanhã tem mais.`);
  }
  try {
    return await pedido();
  } catch (erro) {
    diario.devolverPergunta(userId);
    if (erro instanceof SemModelo) return falha(503, "MODELO_INDISPONIVEL", "A chave do modelo não está no servidor.");
    return falha(503, "MODELO_INDISPONIVEL", mensagemFalha);
  }
}
