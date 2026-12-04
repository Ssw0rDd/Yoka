"use client";

import { useCallback, useEffect, useState } from "react";

// Erro no formato da API ({ error: { code, message } }), com o status HTTP junto.
export class ErroAdmin extends Error {
  constructor(public readonly codigo: string, mensagem: string, public readonly status: number) {
    super(mensagem);
    this.name = "ErroAdmin";
  }
}

export function mensagemAdmin(erro: unknown): string {
  if (erro instanceof ErroAdmin) return erro.message;
  return "Algo deu errado. Tente de novo.";
}

async function erroDaResposta(resposta: Response): Promise<ErroAdmin> {
  const dados = (await resposta.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
  const padrao = resposta.status === 404 ? "Não encontrado." : "O servidor recusou a ação.";
  return new ErroAdmin(dados?.error?.code ?? "INTERNO", dados?.error?.message ?? padrao, resposta.status);
}

async function buscar(url: string, pedido: RequestInit): Promise<Response> {
  try {
    return await fetch(url, pedido);
  } catch (erro) {
    // Cancelado pelo AbortController: status 499 e mensagem vazia, para ninguém mostrar.
    if (erro instanceof DOMException && erro.name === "AbortError") throw new ErroAdmin("CANCELADO", "", 499);
    throw new ErroAdmin("REDE", "Sem conexão com o servidor. Confira a internet e tente de novo.", 0);
  }
}

export async function pedirAdmin<T>(url: string, init?: RequestInit & { corpo?: unknown }): Promise<T> {
  const { corpo, ...resto } = init ?? {};
  const pedido: RequestInit = { credentials: "same-origin", cache: "no-store", ...resto };
  if (corpo !== undefined) {
    pedido.headers = { "Content-Type": "application/json", ...(resto.headers ?? {}) };
    pedido.body = JSON.stringify(corpo);
  }
  const resposta = await buscar(url, pedido);
  if (resposta.status === 204) return undefined as T;
  if (!resposta.ok) throw await erroDaResposta(resposta);
  return (await resposta.json().catch(() => null)) as T;
}

// Baixa um arquivo do painel (CSV) com a sessão atual e devolve o nome salvo.
export async function baixarArquivo(url: string): Promise<string> {
  const resposta = await buscar(url, { credentials: "same-origin", cache: "no-store" });
  if (!resposta.ok) throw await erroDaResposta(resposta);
  const nome = /filename="([^"]+)"/.exec(resposta.headers.get("content-disposition") ?? "")?.[1] ?? "yoka.csv";
  const endereco = URL.createObjectURL(await resposta.blob());
  const link = document.createElement("a");
  link.href = endereco;
  link.download = nome;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Dá tempo de o navegador começar o download antes de liberar o blob.
  window.setTimeout(() => URL.revokeObjectURL(endereco), 2000);
  return nome;
}

type Estado<T> = { chave: string | null; dados: T | null; erro: string | null; status: number | null; em: number | null };

// Lê uma URL e guarda o último resultado. Recarregar mantém os dados antigos na tela.
export function useRecurso<T>(url: string | null) {
  const [versao, setVersao] = useState(0);
  // A versão na chave força um fetch novo mesmo com a URL igual.
  const chave = url ? `${url}#${versao}` : null;
  const [estado, setEstado] = useState<Estado<T>>({ chave: null, dados: null, erro: null, status: null, em: null });

  useEffect(() => {
    if (!url || !chave) return;
    const controle = new AbortController();
    pedirAdmin<T>(url, { signal: controle.signal }).then(
      (dados) => setEstado({ chave, dados, erro: null, status: 200, em: Date.now() }),
      (erro) => {
        if (controle.signal.aborted) return;
        const status = erro instanceof ErroAdmin ? erro.status : null;
        setEstado((anterior) => ({ ...anterior, chave, erro: mensagemAdmin(erro), status }));
      },
    );
    return () => controle.abort();
  }, [url, chave]);

  const recarregar = useCallback(() => setVersao((valor) => valor + 1), []);
  const substituir = useCallback((atualizar: (dados: T) => T) => {
    setEstado((anterior) => (anterior.dados ? { ...anterior, dados: atualizar(anterior.dados) } : anterior));
  }, []);
  // Carregando enquanto o último resultado não é da chave pedida.
  const carregando = chave !== null && chave !== estado.chave;

  return {
    dados: estado.dados,
    erro: carregando ? null : estado.erro,
    status: carregando ? null : estado.status,
    carregando,
    recarregar,
    substituir,
    em: estado.em,
  };
}
