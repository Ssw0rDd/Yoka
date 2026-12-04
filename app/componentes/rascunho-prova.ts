import { apagarPerguntaDaPausaNoNavegador } from "@/lib/cliente/pergunta-pausa";
import type { Resposta } from "@/lib/tutor/types";

// Respostas de uma prova aberta, guardadas no navegador até a correção voltar. Assim trocar
// de aba, fechar o painel, recarregar a página ou um erro do modelo não apaga o que o aluno fez.
const PREFIXO = "yoka.prova.";

function valida(id: string, valor: unknown): valor is Resposta {
  if (!valor || typeof valor !== "object") return false;
  const resposta = valor as Record<string, unknown>;
  return (
    resposta.id === id &&
    (resposta.key === undefined || (typeof resposta.key === "string" && resposta.key.length <= 2)) &&
    (resposta.text === undefined || (typeof resposta.text === "string" && resposta.text.length <= 2000))
  );
}

export function lerRascunho(provaId: string): Record<string, Resposta> {
  try {
    const bruto: unknown = JSON.parse(localStorage.getItem(PREFIXO + provaId) ?? "{}");
    if (!bruto || typeof bruto !== "object") return {};
    return Object.fromEntries(Object.entries(bruto).filter(([id, valor]) => valida(id, valor)));
  } catch {
    return {};
  }
}

export function gravarRascunho(provaId: string, respostas: Record<string, Resposta>) {
  try {
    localStorage.setItem(PREFIXO + provaId, JSON.stringify(respostas));
  } catch {
    // Armazenamento cheio ou bloqueado: a prova segue, só sem a cópia.
  }
}

export function apagarRascunho(provaId: string) {
  try {
    localStorage.removeItem(PREFIXO + provaId);
  } catch {
    // Sem acesso ao armazenamento, não há o que apagar.
  }
}

// Ao sair da conta, nada da prova nem da pergunta devolvida fica no navegador para a próxima pessoa.
export function apagarRascunhos() {
  try {
    for (const chave of Object.keys(localStorage)) if (chave.startsWith(PREFIXO)) localStorage.removeItem(chave);
  } catch {
    // Sem acesso ao armazenamento, não há o que apagar.
  }
  apagarPerguntaDaPausaNoNavegador();
}
