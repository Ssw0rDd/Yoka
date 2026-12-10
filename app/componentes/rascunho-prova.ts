import { apagarPerguntaDaPausaNoNavegador } from "@/lib/cliente/pergunta-pausa";
import type { Resposta } from "@/lib/tutor/types";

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
  }
}

export function apagarRascunho(provaId: string) {
  try {
    localStorage.removeItem(PREFIXO + provaId);
  } catch {
  }
}

const DA_CONTA = [PREFIXO, "yoka-prova-", "yoka-simulado-", "yoka-livraria-", "yoka-marcas:", "yoka-rascunho:", "yoka-quadro:", "yoka-redacao"];

const RASCUNHO_DO_CHAT = /^yoka:[^:]+:rascunho-chat:/;

export function apagarRascunhos() {
  try {
    for (const chave of Object.keys(localStorage)) {
      if (DA_CONTA.some((prefixo) => chave.startsWith(prefixo))) localStorage.removeItem(chave);
    }
  } catch {
  }
  try {
    for (const chave of Object.keys(sessionStorage)) {
      if (RASCUNHO_DO_CHAT.test(chave)) sessionStorage.removeItem(chave);
    }
  } catch {
  }
  apagarPerguntaDaPausaNoNavegador();
}
