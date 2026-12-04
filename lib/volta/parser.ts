// Normaliza o retorno do modelo sobre a resposta da pessoa: o que acertou e o que faltou.
import { z } from "zod";

export const voltaBrutoSchema = z.object({
  acertou: z.string().optional().default(""),
  faltou: z.string().optional().default(""),
});

function linha(bruto: string, teto: number) {
  return bruto.replace(/\s+/g, " ").trim().slice(0, teto);
}

export function textoDaVolta(bruto: z.infer<typeof voltaBrutoSchema>) {
  const acertou = linha(bruto.acertou, 800);
  const faltou = linha(bruto.faltou, 800);
  const partes = [
    acertou ? `O que você acertou: ${acertou}` : "",
    faltou ? `O que faltou: ${faltou}` : "",
  ].filter(Boolean);
  const texto = partes.join("\n\n");
  // A voz lê só um dos dois, dando preferência ao acerto.
  const fala = linha(acertou || faltou, 500);
  return { acertou, faltou, texto, fala, vazio: !texto };
}
