import { diarioAtual } from "@/lib/diario/arquivo";
import { textoDaPausa, type Pausa } from "@/lib/identidade/pausa";

export function respostaDeBloqueio(bloqueio: Pausa, extra?: { nomeGuardado?: boolean }): Response {
  const texto = textoDaPausa(bloqueio);
  return Response.json(
    {
      error: {
        code: "BLOQUEIO" as const,
        message: texto.aviso,
        motivo: bloqueio.motivo,
        ate: bloqueio.ate,
        ...(extra?.nomeGuardado ? { nomeGuardado: true as const } : {}),
      },
    },
    { status: 403 },
  );
}

export async function freioBloqueio(userId: string): Promise<Response | null> {
  const bloqueio = (await diarioAtual()).bloqueioDe(userId);
  if (!bloqueio) return null;
  return respostaDeBloqueio(bloqueio);
}
