import { exameDe, ehMateria, type IdMateria } from "./catalogo";

export type CategoriaVestibular = {
  exame: string;
  nomeLivre?: string;
  dataLivre?: string;
  materias?: IdMateria[];
};

export const MAX_CATEGORIAS = 8;
const DIA = /^\d{4}-\d{2}-\d{2}$/;

export function chaveDaCategoria(categoria: { exame: string; nomeLivre?: string }): string {
  return categoria.exame === "outro" ? `outro:${(categoria.nomeLivre ?? "").trim().toLowerCase()}` : categoria.exame;
}

export function lerCategoria(bruto: unknown): CategoriaVestibular | null {
  if (!bruto || typeof bruto !== "object") return null;
  const { exame, nomeLivre, dataLivre, materias } = bruto as Record<string, unknown>;
  const prova = typeof exame === "string" ? exameDe(exame) : null;
  if (!prova) return null;
  if (prova.id !== "outro") return { exame: prova.id };
  const nome = typeof nomeLivre === "string" ? nomeLivre.replace(/\s+/g, " ").trim().slice(0, 60) : "";
  if (!nome) return null;
  const escolhidas = Array.isArray(materias) ? [...new Set(materias.filter(ehMateria))] : [];
  return {
    exame: "outro",
    nomeLivre: nome,
    ...(typeof dataLivre === "string" && DIA.test(dataLivre) ? { dataLivre } : {}),
    ...(escolhidas.length ? { materias: escolhidas } : {}),
  };
}

export function lerCategorias(bruto: unknown): CategoriaVestibular[] {
  if (!Array.isArray(bruto)) return [];
  const vistas = new Set<string>();
  const saida: CategoriaVestibular[] = [];
  for (const item of bruto) {
    const categoria = lerCategoria(item);
    if (!categoria) continue;
    const chave = chaveDaCategoria(categoria);
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    saida.push(categoria);
    if (saida.length >= MAX_CATEGORIAS) break;
  }
  return saida;
}

const BASICAS_LIVRE: IdMateria[] = ["portugues", "matematica", "historia", "geografia"];

export function materiasDaCategoria(categoria: CategoriaVestibular): IdMateria[] {
  if (categoria.exame === "outro") return [...(categoria.materias?.length ? categoria.materias : BASICAS_LIVRE)];
  return (exameDe(categoria.exame)?.materias ?? []).filter((materia) => materia !== "redacao");
}

export function nomeDaCategoria(categoria: { exame: string; nomeLivre?: string }): string {
  if (categoria.exame === "outro") return categoria.nomeLivre || "Concurso";
  return exameDe(categoria.exame)?.sigla ?? "Prova";
}

export function cobraRedacao(categoria: CategoriaVestibular): boolean {
  if (categoria.exame === "outro") return Boolean(categoria.materias?.includes("redacao"));
  return Boolean(exameDe(categoria.exame)?.materias.includes("redacao"));
}

type ChatComVestibular = { id: string; updatedAt: string; vestibular?: { exame: string; materia: IdMateria; nomeLivre?: string; dataLivre?: string } };

export function categoriasDaPessoa(salvas: CategoriaVestibular[], chats: readonly ChatComVestibular[]): CategoriaVestibular[] {
  const saida = [...salvas];
  const vistas = new Set(saida.map(chaveDaCategoria));
  for (const chat of chats) {
    const vestibular = chat.vestibular;
    if (!vestibular) continue;
    const chave = chaveDaCategoria(vestibular);
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    saida.push(vestibular.exame === "outro"
      ? { exame: "outro", nomeLivre: vestibular.nomeLivre ?? "Concurso", ...(vestibular.dataLivre ? { dataLivre: vestibular.dataLivre } : {}), materias: [vestibular.materia] }
      : { exame: vestibular.exame });
  }
  return saida;
}

export function chatsDaSubcategoria<T extends ChatComVestibular>(chats: readonly T[], categoria: CategoriaVestibular, materia: IdMateria): T[] {
  const chave = chaveDaCategoria(categoria);
  return chats
    .filter((chat) => chat.vestibular && chat.vestibular.materia === materia && chaveDaCategoria(chat.vestibular) === chave)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

function veioDe(categoria: CategoriaVestibular, origem: string): boolean {
  const alvo = origem.trim().toLowerCase();
  if (!alvo || alvo === "outro") return false;
  if (categoria.exame === "outro") return (categoria.nomeLivre ?? "").toLowerCase().slice(0, 20).trim() === alvo.slice(0, 20).trim();
  return categoria.exame === alvo || (exameDe(categoria.exame)?.sigla.toLowerCase() ?? "") === alvo;
}

export function categoriaDaMateria(categorias: readonly CategoriaVestibular[], materia: string, origem = ""): CategoriaVestibular | null {
  if (!ehMateria(materia)) return categorias[0] ?? null;
  const cobre = (categoria: CategoriaVestibular) => materiasDaCategoria(categoria).includes(materia);
  return (origem ? categorias.find((categoria) => veioDe(categoria, origem) && cobre(categoria)) : undefined)
    ?? categorias.find(cobre)
    ?? null;
}
