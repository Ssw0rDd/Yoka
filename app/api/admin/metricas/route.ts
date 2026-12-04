import { exigirAdmin } from "@/lib/admin/acesso";
import { periodoDe } from "@/lib/admin/metricas";
import { invalido } from "@/lib/api/http";

// Números do painel para 7, 30 ou 90 dias de São Paulo, com o período anterior para comparar.
export async function GET(req: Request) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  const dias = periodoDe(new URL(req.url).searchParams.get("dias"));
  if (!dias) return invalido("Use dias=7, 30 ou 90.");
  return Response.json(acesso.diario.metricas(dias), { headers: { "Cache-Control": "private, no-store" } });
}
