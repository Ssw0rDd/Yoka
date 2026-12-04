import { exigirAdmin } from "@/lib/admin/acesso";
import { coincide, lerConsultaAdmin, paginaDe } from "@/lib/admin/consulta";
import { invalido } from "@/lib/api/http";

// Lista paginada de pessoas, com busca por ID, nome ou e-mail.
export async function GET(req: Request) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  const consulta = lerConsultaAdmin(req);
  if (!consulta) return invalido("Consulta inválida. Use pagina de 1 a 99999, tamanho de 1 a 100 e busca de até 100 caracteres.");
  const itens = acesso.diario.listarPessoas().filter((pessoa) => coincide(consulta, pessoa.id, pessoa.nome, pessoa.email ?? ""));
  return Response.json(paginaDe(itens, consulta), { headers: { "Cache-Control": "private, no-store" } });
}
