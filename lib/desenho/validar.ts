import { z } from "zod";
import { LIMITE_PONTOS_TOTAL, LIMITE_PONTOS_TRACO, LIMITE_TRACOS, type Traco } from "./tracos";
import type { ProvaPublica } from "@/lib/tutor/types";

const tracoSchema = z.object({
  cor: z.string().regex(/^#[0-9a-f]{6}$/i),
  largura: z.number().min(0.5).max(48),
  modo: z.enum(["caneta", "marca"]),
  pontos: z
    .array(z.number().finite().min(-100_000).max(100_000))
    .min(2)
    .max(LIMITE_PONTOS_TRACO)
    .refine((pontos) => pontos.length % 2 === 0, "pontos em pares"),
});

export const tracosSchema = z
  .array(tracoSchema)
  .max(LIMITE_TRACOS)
  .refine(
    (tracos) => tracos.reduce((soma, traco) => soma + traco.pontos.length, 0) <= LIMITE_PONTOS_TOTAL,
    "desenho grande demais",
  );

// "mapa" ou "prova.<id da prova>.<id da questão>", e só de prova que existe neste chat.
export function alvoValido(alvo: string, provas: ProvaPublica[]): boolean {
  if (alvo === "mapa") return true;
  const partes = /^prova\.([\w-]{1,64})\.([\w-]{1,32})$/.exec(alvo);
  if (!partes) return false;
  const prova = provas.find((item) => item.id === partes[1]);
  return Boolean(prova?.items.some((item) => item.id === partes[2]));
}

export type { Traco };
