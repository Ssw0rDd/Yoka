import { operacaoDoPainel, operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { exigirAdmin } from "./acesso";
import { semAdmin } from "./emails";

type AcessoAdmin = Extract<Awaited<ReturnType<typeof exigirAdmin>>, { ok: true }>;

export function comPainelAtual(acesso: AcessoAdmin, executar: (atual: AcessoAdmin) => Promise<Response>): Promise<Response> {
  return operacaoDoPainel(async () => {
    const atual = await exigirAdmin();
    if (!atual.ok) return atual.resposta;
    if (atual.userId !== acesso.userId) return semAdmin();
    return executar(atual);
  });
}

export function comPessoas<T>(ids: readonly string[], executar: () => Promise<T>): Promise<T> {
  const ordenados = [...new Set(ids)].sort();
  const proxima = (indice: number): Promise<T> =>
    indice >= ordenados.length ? executar() : operacaoDoUsuario(ordenados[indice]!, () => proxima(indice + 1));
  return proxima(0);
}
