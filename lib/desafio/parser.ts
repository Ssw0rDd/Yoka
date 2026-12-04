import { z } from "zod";
import type { GabaritoItem, ItemProva } from "@/lib/tutor/types";

// Lê a saída do modelo para o desafio e normaliza cada questão em quatro alternativas A-D.
const LETRAS = ["A", "B", "C", "D"] as const;

const itemSchema = z.object({
  id: z.string().optional().default(""),
  stem: z.string(),
  choices: z.array(z.object({ key: z.string(), label: z.string() })).optional().default([]),
  answer: z.string(),
  why: z.string().optional().default(""),
});

export const desafioBrutoSchema = z.object({
  ready: z.boolean(),
  falta: z.string().optional().default(""),
  items: z.array(itemSchema).optional().default([]),
});

export function itemPublico(item: GabaritoItem): ItemProva {
  return { id: item.id, kind: "multipla", stem: item.stem, choices: item.choices };
}

export function normalizarItemDesafio(item: z.infer<typeof itemSchema>, indice: number): GabaritoItem | null {
  const stem = item.stem.trim().slice(0, 400);
  if (!stem) return null;
  const limpas = item.choices
    .map((opcao) => ({ key: opcao.key.trim().toUpperCase(), label: opcao.label.trim().slice(0, 160) }))
    .filter((opcao) => opcao.label)
    .slice(0, 4);
  // O modelo às vezes responde com o texto da alternativa em vez da letra.
  let certa = limpas.findIndex((opcao) => opcao.key === item.answer.trim().toUpperCase());
  if (certa < 0) certa = limpas.findIndex((opcao) => opcao.label.toLowerCase() === item.answer.trim().toLowerCase());
  // Questão sem exatamente quatro alternativas ou sem resposta reconhecível é descartada.
  // As letras são refeitas depois do filtro, então a resposta segue a posição.
  if (limpas.length !== 4 || certa < 0) return null;
  return {
    id: `d${indice + 1}`,
    kind: "multipla",
    stem,
    choices: limpas.map((opcao, pos) => ({ key: LETRAS[pos]!, label: opcao.label })),
    answer: LETRAS[certa]!,
    why: item.why.trim().slice(0, 800),
  };
}

export function itensDoDesafio(bruto: z.infer<typeof desafioBrutoSchema>): GabaritoItem[] {
  if (!bruto.ready) return [];
  return bruto.items
    .map((item, indice) => normalizarItemDesafio(item, indice))
    .filter((item): item is GabaritoItem => item !== null)
    .slice(0, 10);
}

// Abaixo de cinco questões válidas o desafio não sai.
export function desafioPronto(itens: GabaritoItem[]): boolean {
  return itens.length >= 5;
}
