import { exigirAdmin } from "@/lib/admin/acesso";
import { coincide, lerConsultaAdmin } from "@/lib/admin/consulta";
import { linhasCsv, recursoCsv, respostaCsv } from "@/lib/admin/csv";
import { ROTULO_LOG, tipoDoLog } from "@/lib/admin/log";
import { comPainelAtual } from "@/lib/admin/operacao";
import { falha, invalido, muitos } from "@/lib/api/http";
import { permitir } from "@/lib/limite";
import { diaEmSaoPaulo } from "@/lib/planos/planos";

// CSV de pessoas, pagamentos ou registros com o mesmo filtro da tela (`q` e, em registros, `tipo`).
// Sem senha, hash, token, chave de checkout ou nota interna. Cada exportação entra na auditoria.
export async function GET(req: Request) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  const busca = new URL(req.url).searchParams;
  const recurso = recursoCsv(busca.get("recurso"));
  const consulta = lerConsultaAdmin(req);
  const tipoBruto = busca.get("tipo");
  const tipo = tipoBruto ? tipoDoLog(tipoBruto) : null;
  if (!recurso || !consulta || (tipoBruto && !tipo)) {
    return invalido("Use recurso=pessoas, pagamentos ou registros, busca de até 100 caracteres e um tipo conhecido.");
  }
  if (!permitir(`admin-csv-${acesso.userId}`, 10)) return muitos("Muitas exportações seguidas. Espere um minuto.");

  return comPainelAtual(acesso, async (atual) => {
    const { diario } = atual;
    let cabecalho: string[];
    let linhas: unknown[][];
    if (recurso === "pessoas") {
      cabecalho = ["id", "nome", "email", "origem", "plano_vigente", "plano_contratado", "plano_ate", "pausada", "motivo_pausa", "pausada_ate", "perguntas_hoje", "teto_hoje"];
      linhas = diario.listarPessoas()
        .filter((pessoa) => coincide(consulta, pessoa.id, pessoa.nome, pessoa.email ?? ""))
        .map((pessoa) => [
          pessoa.id, pessoa.nome, pessoa.email, pessoa.origem, pessoa.planoAtual, pessoa.plano, pessoa.planoAte,
          pessoa.bloqueada ? "sim" : "nao", pessoa.motivoBloqueio, pessoa.bloqueadaAte, pessoa.usadasHoje, pessoa.tetoHoje,
        ]);
    } else if (recurso === "pagamentos") {
      const pagamentos = diario.todosPagamentos();
      const nomes = diario.nomesDe(pagamentos.map((item) => item.userId));
      cabecalho = ["id", "em", "pessoa_id", "pessoa_nome", "plano", "valor_centavos", "checkout_id"];
      linhas = pagamentos
        .filter((item) => coincide(consulta, item.id, item.userId, nomes[item.userId] ?? "", item.plano))
        .map((item) => [item.id, item.em, item.userId, nomes[item.userId] ?? "", item.plano, item.valorCentavos, item.checkoutId ?? ""]);
    } else {
      const registros = diario.consultarRegistros().filter((item) =>
        (!tipo || item.tipo === tipo) && coincide(consulta, item.tipo, ROTULO_LOG[item.tipo] ?? item.tipo, item.detalhe, item.userId ?? ""));
      const nomes = diario.nomesDe(registros.flatMap((item) => (item.userId ? [item.userId] : [])));
      cabecalho = ["id", "em", "tipo", "rotulo", "detalhe", "pessoa_id", "pessoa_nome"];
      linhas = registros.map((item) => [
        item.id, item.em, item.tipo, ROTULO_LOG[item.tipo] ?? item.tipo, item.detalhe, item.userId ?? "", item.userId ? nomes[item.userId] ?? "" : "",
      ]);
    }
    const desfazer = diario.prepararReversaoPainel();
    diario.registrarExportacao(atual.userId, recurso, linhas.length);
    try {
      await diario.garantirGravado();
    } catch {
      desfazer();
      return falha(503, "INTERNO", "Não consegui registrar a exportação. Tente de novo.");
    }
    return respostaCsv(`yoka-${recurso}-${diaEmSaoPaulo()}.csv`, linhasCsv(cabecalho, linhas));
  });
}
