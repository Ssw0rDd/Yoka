import { exigirAdmin } from "@/lib/admin/acesso";
import { coincide, lerConsultaAdmin, paginaDe } from "@/lib/admin/consulta";
import { atividadePorDia, rotuloDaEntrada, tipoDaLinha } from "@/lib/admin/linha";
import { invalido, naoEncontrado } from "@/lib/api/http";

// Linha do tempo de uma pessoa: registros dela e ações da equipe sobre ela, do mais novo ao mais velho.
// Só admin; quem não é recebe 404, como nas outras rotas do painel.
export async function GET(req: Request, contexto: { params: Promise<{ id: string }> }) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  const { id } = await contexto.params;
  if (!id || id.length > 80) return invalido();
  const consulta = lerConsultaAdmin(req);
  const tipoBruto = new URL(req.url).searchParams.get("tipo");
  const tipo = tipoBruto === null || tipoBruto === "" ? null : tipoDaLinha(tipoBruto);
  if (!consulta || (tipoBruto && !tipo)) {
    return invalido("Consulta inválida. Use pagina de 1 a 99999, tamanho de 1 a 100, busca de até 100 caracteres e um tipo conhecido.");
  }
  const { diario } = acesso;
  if (!diario.pessoaExistente(id)) return naoEncontrado("Pessoa");

  const linha = diario.linhaDoTempo(id);
  const porTipo: Record<string, number> = {};
  for (const entrada of linha) porTipo[entrada.tipo] = (porTipo[entrada.tipo] ?? 0) + 1;
  const filtradas = linha.filter((entrada) =>
    (!tipo || entrada.tipo === tipo) && coincide(consulta, entrada.tipo, rotuloDaEntrada(entrada), entrada.acao ?? "", entrada.detalhe));
  const pagina = paginaDe(filtradas, consulta);
  const admins = pagina.itens.flatMap((entrada) => (entrada.adminId ? [entrada.adminId] : []));

  return Response.json({
    ...pagina,
    porTipo,
    atividade: atividadePorDia(linha, Date.now()),
    nomes: diario.nomesDe(admins),
  }, { headers: { "Cache-Control": "private, no-store" } });
}
