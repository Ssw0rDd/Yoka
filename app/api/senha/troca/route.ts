import { diarioAtual } from "@/lib/diario/arquivo";
import { ipDoPedido, tokenResetValido } from "@/lib/identidade/reset";
import { corpoJson, falha, invalido, muitos } from "@/lib/api/http";
import { permitir } from "@/lib/limite";

// Troca a senha com o token do e-mail de redefinição. Não há sessão, então o limite é por IP.
export async function POST(req: Request) {
  const ip = ipDoPedido(req);
  if (!permitir(`reset-troca-${ip}`, 8, 15 * 60_000)) {
    return muitos("Muitas tentativas. Espere um pouco.");
  }
  const bruto = (await corpoJson(req)) as { token?: unknown; senha?: unknown } | null;
  const token = String(bruto?.token ?? "");
  const senha = String(bruto?.senha ?? "");
  if (!tokenResetValido(token) || senha.length < 8 || senha.length > 72) {
    return invalido("Este link não vale mais. Peça outro recado.");
  }
  const diario = await diarioAtual();
  let ok: boolean;
  try {
    ok = await diario.consumirReset(token, senha);
    await diario.garantirGravado();
  } catch {
    return falha(503, "INTERNO", "Não consegui guardar a senha. Tente de novo.");
  }
  if (!ok) return invalido("Este link não vale mais. Peça outro recado.");
  return Response.json({ ok: true });
}
