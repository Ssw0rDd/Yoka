import { exigirAdmin } from "@/lib/admin/acesso";
import { coincide, lerConsultaAdmin, paginaDe } from "@/lib/admin/consulta";
import { ROTULO_LOG, tipoDoLog } from "@/lib/admin/log";
import { invalido } from "@/lib/api/http";

// Registros do sistema paginados, com filtro opcional por tipo e busca livre.
export async function GET(req: Request) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  const consulta = lerConsultaAdmin(req);
  const tipoBruto = new URL(req.url).searchParams.get("tipo");
  const tipo = tipoBruto === null ? null : tipoDoLog(tipoBruto);
  // Tipo desconhecido recusa a consulta em vez de devolver lista vazia.
  if (!consulta || (tipoBruto !== null && !tipo)) return invalido("Consulta inválida.");
  const itens = acesso.diario.consultarRegistros().filter((item) =>
    (!tipo || item.tipo === tipo) && coincide(consulta, item.tipo, ROTULO_LOG[item.tipo], item.detalhe, item.userId ?? ""));
  const pagina = paginaDe(itens, consulta);
  const donos = pagina.itens.flatMap((item) => (item.userId ? [item.userId] : []));
  return Response.json({ ...pagina, nomes: acesso.diario.nomesDe(donos) }, { headers: { "Cache-Control": "private, no-store" } });
}
