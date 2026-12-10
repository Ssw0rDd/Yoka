import { falha, muitos, semSessao } from "@/lib/api/http";
import { diarioAtual, type DiarioArquivo } from "@/lib/diario/arquivo";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { usuarioId } from "@/lib/identidade/sessao";
import { ehCancelado } from "@/lib/tutor/cancelamento";
import { SemModelo } from "./modelo";

const emCurso = new Map<string, string>();

export type EtapasDoPedido<T, R> = {
  ocupado: string;
  mensagemFalha: string;
  montar: (diario: DiarioArquivo) => T;
  pedir: (dados: T, diario: DiarioArquivo) => Promise<R>;
  responder: (valor: R, dados: T, diario: DiarioArquivo) => Promise<Response> | Response;
};

export async function comPergunta<T, R>(userId: string, etapas: EtapasDoPedido<T, R>): Promise<Response> {
  const chave = `${userId}:modelo`;
  const outro = emCurso.get(chave);
  if (outro) return muitos(outro);
  emCurso.set(chave, etapas.ocupado);
  try {
    const reserva = await operacaoDoUsuario(userId, async (): Promise<Response | { diario: DiarioArquivo; dados: T }> => {
      if (await usuarioId() !== userId) return semSessao();
      const diario = await diarioAtual();
      const dados = etapas.montar(diario);
      if (!diario.reservarPergunta(userId)) {
        return muitos(`Suas ${diario.tetoDoDia(userId)} perguntas de hoje acabaram. Amanhã tem mais.`);
      }
      return { diario, dados };
    });
    if (reserva instanceof Response) return reserva;
    const { diario, dados } = reserva;
    let valor: R;
    try {
      valor = await etapas.pedir(dados, diario);
    } catch (erro) {
      diario.devolverPergunta(userId);
      if (ehCancelado(erro)) return new Response(null, { status: 499 });
      if (erro instanceof SemModelo) return falha(503, "MODELO_INDISPONIVEL", "A chave do modelo não está no servidor.");
      return falha(503, "MODELO_INDISPONIVEL", etapas.mensagemFalha);
    }
    return await operacaoDoUsuario(userId, async () => {
      if (await usuarioId() !== userId || !diario.pessoaExistente(userId)) {
        diario.devolverPergunta(userId);
        return semSessao();
      }
      return etapas.responder(valor, dados, diario);
    });
  } finally {
    emCurso.delete(chave);
  }
}
