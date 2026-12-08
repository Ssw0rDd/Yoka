import { z } from "zod";
import { NOTAS_COMPETENCIA, type Competencia, type Redacao } from "@/lib/diario/preparo";

export const MIN_CARACTERES = 300;
export const MAX_CARACTERES = 6000;

export const correcaoSchema = z.object({
  competencias: z.array(z.object({ nota: z.number(), comentario: z.string() })).length(5),
  resumo: z.string().optional().default(""),
});

export function notaNaEscala(nota: number): number {
  if (!Number.isFinite(nota)) return 0;
  return NOTAS_COMPETENCIA.reduce((melhor, valor) => (Math.abs(valor - nota) < Math.abs(melhor - nota) ? valor : melhor), 0);
}

export function textoDaRedacao(bruto: string): string {
  return bruto.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, MAX_CARACTERES);
}

export function linhasEstimadas(texto: string): number {
  return texto.split("\n").reduce((soma, paragrafo) => soma + Math.max(1, Math.ceil(paragrafo.length / 70)), 0);
}

export function pedidoDaCorrecao(tema: string, texto: string): string {
  return `<tema>${tema.replace(/[<>]/g, "")}</tema>\n<redacao>\n${texto.replace(/<\/?redacao>/gi, "")}\n</redacao>`;
}

export function montarRedacao(tema: string, texto: string, bruto: z.infer<typeof correcaoSchema>, agora = Date.now()): Redacao {
  const competencias: Competencia[] = bruto.competencias.map((item) => ({
    nota: notaNaEscala(item.nota),
    comentario: item.comentario.replace(/\s+/g, " ").trim().slice(0, 700),
  }));
  return {
    id: crypto.randomUUID().slice(0, 12),
    tema: tema.slice(0, 200),
    texto,
    competencias,
    total: competencias.reduce((soma, item) => soma + item.nota, 0),
    resumo: bruto.resumo.replace(/\s+/g, " ").trim().slice(0, 700),
    em: new Date(agora).toISOString(),
  };
}
