import { operacaoDoPainel, operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { exigirAdmin } from "./acesso";
import { semAdmin } from "./emails";

type AcessoAdmin = Extract<Awaited<ReturnType<typeof exigirAdmin>>, { ok: true }>;

// Roda a ação na fila do painel e confere o admin de novo lá dentro: entre o pedido chegar e a vez
// dele, o acesso pode ter caído. Se a sessão virou de outra pessoa, responde como se não fosse admin.
export function comPainelAtual(acesso: AcessoAdmin, executar: (atual: AcessoAdmin) => Promise<Response>): Promise<Response> {
  return operacaoDoPainel(async () => {
    const atual = await exigirAdmin();
    if (!atual.ok) return atual.resposta;
    if (atual.userId !== acesso.userId) return semAdmin();
    return executar(atual);
  });
}

// Segura a fila de cada pessoa do lote, sempre na mesma ordem (IDs ordenados), antes de executar.
// Só o painel pega várias filas ao mesmo tempo, e ele já é serializado: não há espera cruzada.
export function comPessoas<T>(ids: readonly string[], executar: () => Promise<T>): Promise<T> {
  const ordenados = [...new Set(ids)].sort();
  const proxima = (indice: number): Promise<T> =>
    indice >= ordenados.length ? executar() : operacaoDoUsuario(ordenados[indice]!, () => proxima(indice + 1));
  return proxima(0);
}
