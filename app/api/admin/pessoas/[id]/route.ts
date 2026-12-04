import { exigirAdmin } from "@/lib/admin/acesso";
import { aplicarPessoa } from "@/lib/admin/acoes";
import { comPainelAtual } from "@/lib/admin/operacao";
import { resetPorEmailPronto } from "@/lib/admin/senha";
import { corpoJson, falha, invalido, naoEncontrado } from "@/lib/api/http";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { permitir } from "@/lib/limite";

// Ficha da pessoa para o painel: dados da lista mais o que só a equipe vê
// (nota interna, perguntas extras de hoje, se dá para mandar redefinição de senha).
export async function GET(_req: Request, contexto: { params: Promise<{ id: string }> }) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  const { id } = await contexto.params;
  if (!id || id.length > 80) return invalido();
  const { diario } = acesso;
  if (!diario.pessoaExistente(id)) return naoEncontrado("Pessoa");
  const pessoa = diario.listarPessoas().find((item) => item.id === id) ?? null;
  const nota = diario.notaDe(id);
  return Response.json({
    pessoa,
    nota,
    extrasHoje: diario.extrasHoje(id),
    temSenha: diario.temSenha(id),
    resetDisponivel: resetPorEmailPronto(),
    nomes: diario.nomesDe(nota ? [nota.adminId] : []),
  }, { headers: { "Cache-Control": "private, no-store" } });
}

// Pausa, troca de plano, zerar a cota do dia e estender a validade; os campos podem vir juntos.
export async function PATCH(req: Request, contexto: { params: Promise<{ id: string }> }) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  if (!permitir(`admin-${acesso.userId}`, 30)) return invalido("Muitas ações seguidas. Espere um minuto.");
  const { id } = await contexto.params;
  if (!id || id.length > 80) return invalido();
  if (!acesso.diario.pessoaExistente(id)) return naoEncontrado("Pessoa");
  const corpo = (await corpoJson(req)) as { bloqueada?: unknown; plano?: unknown; zerar?: unknown; dias?: unknown; planoAteEsperado?: unknown } | null;
  if (!corpo || (corpo.bloqueada === undefined && corpo.plano === undefined && corpo.zerar === undefined && corpo.dias === undefined)) {
    return invalido();
  }
  const dias = corpo.dias === undefined ? null : Number(corpo.dias);
  if (dias !== null && (!Number.isInteger(dias) || dias < 1 || dias > 365)) {
    return invalido("A extensão fica entre 1 e 365 dias.");
  }
  if (dias !== null && !(corpo.planoAteEsperado === null || (typeof corpo.planoAteEsperado === "string" && corpo.planoAteEsperado.length <= 40))) {
    return invalido("Informe a validade atual do plano para estender.");
  }
  return comPainelAtual(acesso, async (atual) => operacaoDoUsuario(id, async () => {
    const pessoa = atual.diario.pessoaExistente(id);
    if (!pessoa) return naoEncontrado("Pessoa");
    // planoAteEsperado evita estender duas vezes quando duas abas mandam a mesma extensão.
    if (dias !== null && (pessoa.planoAte ?? null) !== corpo.planoAteEsperado) {
      return falha(409, "CONFLITO", "A validade do plano mudou em outra aba. Atualize o painel e tente de novo.");
    }
    const desfazer = atual.diario.prepararReversao(id);
    const erro = aplicarPessoa(atual.diario, id, atual.userId, corpo, atual.diario.planoDe(id).id);
    if (erro) return invalido(erro);
    if (corpo.zerar === true) atual.diario.zerarCota(id, atual.userId);
    if (dias !== null) {
      const aviso = atual.diario.estender(id, dias, atual.userId);
      if (aviso) {
        desfazer();
        return invalido(aviso);
      }
    }
    try {
      await atual.diario.garantirGravado();
    } catch {
      desfazer();
      return falha(503, "INTERNO", "Não consegui guardar a alteração.");
    }
    // Só a pessoa alterada; o painel relê a página da lista.
    return Response.json({ pessoa: atual.diario.listarPessoas().find((item) => item.id === id) ?? null });
  }));
}
