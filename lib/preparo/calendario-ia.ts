import { z } from "zod";
import { TIPOS_ITEM, type ItemCalendario, type TipoItem } from "@/lib/diario/preparo";
import { MATERIAS, ehMateria } from "@/lib/vestibular/catalogo";
import { ITENS_POR_DIA, diaNaJanela, limparItem, type ItemNovo } from "./pessoa";

export const MAX_DIAS_PROPOSTA = 62;

export const propostaSchema = z.object({
  resumo: z.string().optional().default(""),
  itens: z.array(z.object({
    dia: z.string(),
    materia: z.string().optional().default(""),
    titulo: z.string(),
    tipo: z.string(),
    minutos: z.number().nullable().optional(),
  })),
});

export type ProvaDaPessoa = { nome: string; materias: string[]; data: string | null; dias: number | null };

export function pedidoDoCalendario(entrada: {
  pedido: string;
  de: string;
  ate: string;
  hoje: string;
  provas: ProvaDaPessoa[];
  fracas: { materia: string; pct: number }[];
  rotina: string[];
  marcados: ItemCalendario[];
}): string {
  const provas = entrada.provas.length
    ? entrada.provas.map((prova) => `- ${prova.nome}: ${prova.data ?? "sem data"}${prova.dias !== null ? ` (faltam ${prova.dias} dias)` : ""}; matérias: ${prova.materias.map((id) => (ehMateria(id) ? MATERIAS[id].nome : id)).join(", ")}`).join("\n")
    : "- nenhuma prova escolhida ainda; monte um plano geral do ensino médio";
  const fracas = entrada.fracas.length ? entrada.fracas.map((item) => `${MATERIAS[item.materia as keyof typeof MATERIAS]?.nome ?? item.materia} ${item.pct}%`).join("; ") : "sem simulados ainda";
  const marcados = entrada.marcados.slice(0, 60).map((item) => `${item.dia} ${item.tipo} ${item.titulo}`).join("\n");
  return [
    `<hoje>${entrada.hoje}</hoje>`,
    `<periodo>${entrada.de} a ${entrada.ate}</periodo>`,
    `<provas>\n${provas}\n</provas>`,
    `<desempenho>${fracas}</desempenho>`,
    `<rotina>${entrada.rotina.length ? entrada.rotina.join(", ") : "todos os dias"}</rotina>`,
    `<ja_marcado>\n${marcados}\n</ja_marcado>`,
    `<pedido>${entrada.pedido.replace(/[<>]/g, "").slice(0, 500)}</pedido>`,
  ].join("\n");
}

export function conferirProposta(
  bruto: z.infer<typeof propostaSchema>,
  contexto: { de: string; ate: string; hoje: string; ocupados: Record<string, number>; limitePorMateria: Record<string, string> },
): ItemNovo[] {
  const porDia = new Map(Object.entries(contexto.ocupados));
  const saida: ItemNovo[] = [];
  for (const item of bruto.itens.slice(0, 120)) {
    if (item.dia < contexto.de || item.dia > contexto.ate || !diaNaJanela(item.dia, contexto.hoje)) continue;
    const tipo = TIPOS_ITEM.includes(item.tipo as TipoItem) ? (item.tipo as TipoItem) : null;
    if (!tipo) continue;
    const limite = item.materia ? contexto.limitePorMateria[item.materia] : undefined;
    if (limite && item.dia > limite) continue;
    const limpo = limparItem({ dia: item.dia, materia: item.materia, titulo: item.titulo, tipo, minutos: item.minutos ?? null }, contexto.hoje);
    if (typeof limpo === "string") continue;
    const ocupados = porDia.get(limpo.dia) ?? 0;
    if (ocupados >= ITENS_POR_DIA) continue;
    porDia.set(limpo.dia, ocupados + 1);
    saida.push(limpo);
  }
  return saida;
}
