import type { z } from "zod";
import { completeRole, type UsoModelo } from "@/lib/tutor/gateway";
import { escolherChamada } from "@/lib/tutor/kafox";
import { CONSTITUICAO } from "@/lib/tutor/prompts";
import { lerJson } from "@/lib/tutor/texto";
import type { Funcao } from "@/lib/tutor/types";

export class SemModelo extends Error {
  constructor() {
    super("A chave do modelo não está no servidor.");
    this.name = "SemModelo";
  }
}

export type OpcoesPedido = {
  prioridade?: number;
  signal?: AbortSignal;
  registrar?: (uso: UsoModelo) => void;
};

export async function pedirJson<T>(
  funcao: Funcao,
  prompt: string,
  usuario: string,
  schema: z.ZodType<T>,
  opcoes: OpcoesPedido = {},
): Promise<T> {
  const chamar = escolherChamada();
  if (!chamar) throw new SemModelo();
  const mensagens = [
    { role: "system" as const, content: `${CONSTITUICAO}\n\n${prompt}` },
    { role: "user" as const, content: `${usuario}\n\nExecute só a função acima e devolva só o JSON dela.` },
  ];
  const bruto = await completeRole(funcao, mensagens, chamar, {
    prioridade: opcoes.prioridade ?? 0,
    ...(opcoes.signal ? { signal: opcoes.signal } : {}),
    aceitar: (texto) => {
      try {
        return schema.safeParse(lerJson(texto)).success;
      } catch {
        return false;
      }
    },
    ...(opcoes.registrar ? { registrar: opcoes.registrar } : {}),
  });
  return schema.parse(lerJson(bruto));
}
