import { auth } from "@/auth";
import { diarioAtual, type DiarioArquivo } from "@/lib/diario/arquivo";
import { freioBloqueio } from "@/lib/api/bloqueio";
import { adminAutorizado, semAdmin } from "./emails";

export { adminAutorizado, emailsAdmin, semAdmin } from "./emails";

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
