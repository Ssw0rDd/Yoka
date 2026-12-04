import { diarioAtual } from "@/lib/diario/arquivo";

// Anota uso de voz no registro da pessoa. Só tamanho e resultado, nunca o texto ou o áudio.
// Um registro que falha não pode derrubar a resposta de voz.
export async function registrarVoz(userId: string, detalhe: string): Promise<void> {
  try {
    const diario = await diarioAtual();
    if (typeof diario.registrarLog === "function") diario.registrarLog("voz", detalhe, userId);
  } catch { /* Registro é acessório. */ }
}
