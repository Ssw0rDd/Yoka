import type { NoMapa } from "@/lib/tutor/types";

export const LIMITE_NOS = 120;

export function adicionarNo(
  nos: NoMapa[],
  titulo: string,
  parentId: string | null,
  id = `manual-${crypto.randomUUID()}`,
): NoMapa[] | null {
  const title = titulo.replace(/\s+/g, " ").trim().slice(0, 60);
  if (!title) return null;
  if (parentId !== null && !nos.some((no) => no.id === parentId)) return null;
  if (nos.length >= LIMITE_NOS) return null;
  return [...nos, { id, title, parentId, mastery: "novo", manual: true }];
}

export function removerNo(nos: NoMapa[], id: string): NoMapa[] | "nao-achado" | "nao-manual" {
  const alvo = nos.find((no) => no.id === id);
  if (!alvo) return "nao-achado";
  if (!alvo.manual) return "nao-manual";
  return nos
    .filter((no) => no.id !== id)
    .map((no) => (no.parentId === id ? { ...no, parentId: alvo.parentId } : no));
}
