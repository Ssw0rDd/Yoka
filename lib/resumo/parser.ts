import { z } from "zod";

export const resumoBrutoSchema = z.object({
  resumo: z.string().optional().default(""),
  speechText: z.string().optional().default(""),
  linhas: z.array(z.string()).optional().default([]),
});

export function textoDoResumo(bruto: z.infer<typeof resumoBrutoSchema>): { texto: string; fala: string; vazio: boolean } {
  const paragrafo = bruto.resumo.replace(/\s+/g, " ").trim().slice(0, 1200);
  const linhas = bruto.linhas
    .map((linha) => linha.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, 5)
    .map((linha) => (linha.startsWith("- ") ? linha : `- ${linha}`));
  const texto = [paragrafo, ...linhas].filter(Boolean).join("\n");
  const fala = (bruto.speechText || paragrafo).replace(/\s+/g, " ").trim().slice(0, 500);
  return { texto, fala, vazio: !texto };
}
