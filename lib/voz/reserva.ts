import { ehCancelado } from "@/lib/tutor/cancelamento";

export class SemFala extends Error {
  constructor() {
    super("A transcrição voltou vazia: só ruído.");
  }
}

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
      if (ehCancelado(erro) || erro instanceof SemFala) throw erro;
      ultimo = erro instanceof Error ? erro.message : "Falha na voz.";
    }
  }
  throw new Error(ultimo);
}
