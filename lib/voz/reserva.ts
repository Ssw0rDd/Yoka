// Tenta os provedores de voz em ordem até um devolver texto. Cancelamento não passa para o próximo.
import { ehCancelado } from "@/lib/tutor/cancelamento";

export async function comReserva(
  tentar: Array<() => Promise<string>>,
): Promise<string> {
  let ultimo = "Sem vendedor de voz.";
  for (const passo of tentar) {
    try {
      const texto = (await passo()).replace(/\s+/g, " ").trim();
      if (texto) return texto;
      ultimo = "A transcrição voltou vazia.";
    } catch (erro) {
      if (ehCancelado(erro)) throw erro;
      ultimo = erro instanceof Error ? erro.message : "Falha na voz.";
    }
  }
  throw new Error(ultimo);
}
