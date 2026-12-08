import type { TemaResumo } from "@/lib/diario/preparo";
import type { Memoria, NoMapa } from "@/lib/tutor/types";

export const MIN_PESSOAS = 3;
export const TETO_TEMAS = 40;
export const JANELA_DIAS = 14;

type ChatResumido = { updatedAt: string; memory: Memoria; mindMap: NoMapa[] };

function chave(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

function temaAceitavel(texto: string): boolean {
  const limpo = texto.trim();
  if (limpo.length < 3 || limpo.length > 60) return false;
  if (/\d|@|https?:|www\.|\.com/i.test(limpo)) return false;
  return limpo.split(/\s+/).length <= 7;
}

export function temasDoChat(chat: ChatResumido): string[] {
  const brutos = [chat.memory?.subject ?? "", ...(chat.memory?.gaps ?? []), ...(chat.mindMap ?? []).map((no) => no.title)];
  return brutos.map((item) => item.replace(/\s+/g, " ").trim()).filter(temaAceitavel);
}

export function resumoGeral(
  entradas: { userId: string; temas: string[] }[],
  minPessoas = MIN_PESSOAS,
  teto = TETO_TEMAS,
): TemaResumo[] {
  const porChave = new Map<string, { nome: Map<string, number>; pessoas: Set<string> }>();
  for (const { userId, temas } of entradas) {
    for (const tema of temas) {
      const k = chave(tema);
      if (!k) continue;
      const atual = porChave.get(k) ?? { nome: new Map(), pessoas: new Set() };
      atual.pessoas.add(userId);
      atual.nome.set(tema, (atual.nome.get(tema) ?? 0) + 1);
      porChave.set(k, atual);
    }
  }
  return [...porChave.values()]
    .filter((item) => item.pessoas.size >= minPessoas)
    .map((item) => ({
      tema: [...item.nome.entries()].sort((a, b) => b[1] - a[1])[0]![0],
      pessoas: item.pessoas.size,
    }))
    .sort((a, b) => b.pessoas - a.pessoas || a.tema.localeCompare(b.tema))
    .slice(0, teto);
}
