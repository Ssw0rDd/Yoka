import { freioBloqueio } from "@/lib/api/bloqueio";
import { muitos, semSessao } from "@/lib/api/http";
import { freioManutencao } from "@/lib/api/manutencao";
import { usuarioId } from "@/lib/identidade/sessao";
import { permitir } from "@/lib/limite";

export type Entrada = { ok: true; userId: string } | { ok: false; resposta: Response };

export async function entrarNoPreparo(chave: string, limite: number, escrita = false): Promise<Entrada> {
  const userId = await usuarioId();
  if (!userId) return { ok: false, resposta: semSessao() };
  const freio = await freioBloqueio(userId);
  if (freio) return { ok: false, resposta: freio };
  if (escrita) {
    const manutencao = await freioManutencao(userId);
    if (manutencao) return { ok: false, resposta: manutencao };
  }
  if (!permitir(`${chave}-${userId}`, limite)) return { ok: false, resposta: muitos("Muitos pedidos seguidos. Espere um minuto.") };
  return { ok: true, userId };
}

export const SEM_CACHE = { headers: { "Cache-Control": "private, no-store" } } as const;
