import type { IdPlano } from "@/lib/planos/planos";
import type { Funcao } from "./types";

export type IdModelo = "yoka-leve" | "yoka-agil" | "yoka-pro" | "yoka-max";

export type ModeloPublico = { id: IdModelo; nome: string; descricao: string; planoMinimo: IdPlano; liberado: boolean; ligado: boolean };

export const MODELOS: readonly { id: IdModelo; nome: string; descricao: string; planoMinimo: IdPlano; cadeia: readonly string[] }[] = [
  {
    id: "yoka-leve",
    nome: "Yoka Leve",
    descricao: "Rápido para dúvidas do dia a dia",
    planoMinimo: "livre",
    cadeia: ["nvidia/nemotron-3.5-super-vl-120b-a12b (free)", "minimax-m3.1-flash:free", "kafox-free"],
  },
  {
    id: "yoka-agil",
    nome: "Yoka Ágil",
    descricao: "Respostas rápidas com mais fôlego",
    planoMinimo: "estudo",
    cadeia: [
      "minimax-m3.1-flash:free",
      "nvidia/nemotron-3.5-super-vl-120b-a12b (free)",
      "openai/gpt-oss-120b (free)",
      "deepseek-freemium (free)",
      "kafox-free",
    ],
  },
  {
    id: "yoka-pro",
    nome: "Yoka Pro",
    descricao: "Explica com mais cuidado e profundidade",
    planoMinimo: "foco",
    cadeia: [
      "nvidia/nemotron-3.5-super-vl-120b-a12b (free)",
      "qwen/qwen3.8-27b (free)",
      "minimax-m3.1-flash:free",
      "openai/gpt-oss-120b (free)",
      "deepseek-freemium (free)",
      "kafox-free",
    ],
  },
  {
    id: "yoka-max",
    nome: "Yoka Max",
    descricao: "O mais forte, para matéria difícil",
    planoMinimo: "tutor",
    cadeia: [
      "nvidia/nemotron-3.5-super-vl-120b-a12b (free)",
      "qwen/qwen3.8-27b (free)",
      "minimax-m3.1-flash:free",
      "openai/gpt-oss-120b (free)",
      "glm-4.5-flash (free)",
      "deepseek-freemium (free)",
      "kafox-free",
    ],
  },
];

export const MODELO_BASE: IdModelo = "yoka-leve";

const ORDEM_PLANO: Record<IdPlano, number> = { livre: 0, estudo: 1, foco: 2, tutor: 3 };

export const FUNCOES_DO_NIVEL: ReadonlySet<Funcao> = new Set<Funcao>([
  "escrita", "prova", "correcao", "cartoes", "desafio", "resumo", "explicar_de_volta", "simulado", "calendario", "redacao",
]);

export function ehIdModelo(valor: unknown): valor is IdModelo {
  return typeof valor === "string" && MODELOS.some((modelo) => modelo.id === valor);
}

export function modeloPorId(id: IdModelo) {
  return MODELOS.find((modelo) => modelo.id === id)!;
}

export function planoLibera(plano: IdPlano, modelo: IdModelo): boolean {
  return (ORDEM_PLANO[plano] ?? 0) >= ORDEM_PLANO[modeloPorId(modelo).planoMinimo];
}

export function limparDesligados(bruto: unknown): IdModelo[] {
  if (!Array.isArray(bruto)) return [];
  return MODELOS.map((modelo) => modelo.id).filter((id) => id !== MODELO_BASE && bruto.includes(id));
}

export function modelosPublicos(plano: IdPlano, desligados: readonly IdModelo[] = []): ModeloPublico[] {
  return MODELOS.map(({ id, nome, descricao, planoMinimo }) => ({
    id,
    nome,
    descricao,
    planoMinimo,
    liberado: planoLibera(plano, id),
    ligado: id === MODELO_BASE || !desligados.includes(id),
  }));
}

export function modeloEfetivo(escolhido: string | undefined, plano: IdPlano, desligados: readonly IdModelo[] = []): IdModelo {
  const disponiveis = modelosPublicos(plano, desligados).filter((modelo) => modelo.liberado && modelo.ligado);
  const escolha = disponiveis.find((modelo) => modelo.id === escolhido);
  if (escolha) return escolha.id;
  return disponiveis.at(-1)?.id ?? MODELO_BASE;
}

export function recusaDoModelo(
  escolhido: unknown,
  plano: IdPlano,
  desligados: readonly IdModelo[] = [],
): { status: 400 | 403; mensagem: string } | null {
  if (!ehIdModelo(escolhido)) return { status: 400, mensagem: "Esse modelo não existe." };
  const modelo = modeloPorId(escolhido);
  if (!planoLibera(plano, escolhido)) {
    const nomePlano = { livre: "Livre", estudo: "Estudo", foco: "Foco", tutor: "Tutor" }[modelo.planoMinimo];
    return { status: 403, mensagem: `O ${modelo.nome} faz parte do plano ${nomePlano}. Um plano maior libera.` };
  }
  if (escolhido !== MODELO_BASE && desligados.includes(escolhido)) {
    return { status: 403, mensagem: `O ${modelo.nome} está desligado agora. Escolha outro modelo.` };
  }
  return null;
}
