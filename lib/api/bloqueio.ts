import { diarioAtual } from "@/lib/diario/arquivo";
import { textoDaPausa, type Pausa } from "@/lib/identidade/pausa";

// 403 com motivo e prazo no corpo; o cliente lê com pausaDoCorpo e mostra a tela de conta pausada.
// nomeGuardado avisa que o título provisório do chat já foi gravado antes do bloqueio, e pode ficar.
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

// null deixa a rota seguir; uma Response é para devolver direto.
export async function freioBloqueio(userId: string): Promise<Response | null> {
  const bloqueio = (await diarioAtual()).bloqueioDe(userId);
  if (!bloqueio) return null;
  return respostaDeBloqueio(bloqueio);
}
