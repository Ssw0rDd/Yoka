import { auth } from "@/auth";
import { diarioAtual, type DiarioArquivo } from "@/lib/diario/arquivo";
import { freioBloqueio } from "@/lib/api/bloqueio";
import { adminAutorizado, semAdmin } from "./emails";

export { adminAutorizado, emailsAdmin, semAdmin } from "./emails";

// Porta de entrada das rotas do painel. Quem não é admin recebe 404, não 403, para a rota nem parecer existir.
// Admin bloqueado também para aqui, pelo mesmo freio das rotas de estudo.
export async function exigirAdmin(): Promise<
  { ok: true; userId: string; email: string; diario: DiarioArquivo } | { ok: false; resposta: Response }
> {
  const sessao = await auth();
  const email = sessao?.user?.email ?? "";
  const userId = sessao?.user?.id ?? "";
  if (!userId || !adminAutorizado(email, userId)) return { ok: false, resposta: semAdmin() };
  const freio = await freioBloqueio(userId);
  if (freio) return { ok: false, resposta: freio };
  return { ok: true, userId, email: email.trim().toLowerCase(), diario: await diarioAtual() };
}
