import { diarioAtual } from "@/lib/diario/arquivo";

export async function registrarVoz(userId: string, detalhe: string): Promise<void> {
  try {
    const diario = await diarioAtual();
    if (typeof diario.registrarLog === "function") diario.registrarLog("voz", detalhe, userId);
  } catch { }
}
