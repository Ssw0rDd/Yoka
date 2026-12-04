import { exigirAdmin } from "@/lib/admin/acesso";
import { coincide, lerConsultaAdmin, paginaDe } from "@/lib/admin/consulta";
import { invalido } from "@/lib/api/http";

// Auditoria paginada das ações da equipe, com busca por ID, admin, ação ou alvo.
export async function GET(req: Request) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  const consulta = lerConsultaAdmin(req);
  if (!consulta) return invalido("Consulta inválida. Use pagina de 1 a 99999, tamanho de 1 a 100 e busca de até 100 caracteres.");
  const itens = acesso.diario.consultarAuditoria().filter((item) => coincide(consulta, item.id, item.adminId, item.acao, item.alvo));
  const pagina = paginaDe(itens, consulta);
  // Nomes só dos IDs desta página, para a lista não depender da lista inteira de pessoas.
  const ids = pagina.itens.flatMap((item) => [item.adminId, item.alvo.split(":")[0] ?? item.alvo]);
  return Response.json({ ...pagina, nomes: acesso.diario.nomesDe(ids) }, { headers: { "Cache-Control": "private, no-store" } });
}
