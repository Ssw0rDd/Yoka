import type { Fonte, Imagem } from "@/lib/tutor/types";

export function dominio(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export type Citacao = { fonte: Fonte; imagem: Imagem | null };

function paginaWiki(id: string, prefixo: "wiki-" | "img-"): string | null {
  if (!id.startsWith(prefixo)) return null;
  const pagina = id.slice(prefixo.length);
  return /^\d+$/.test(pagina) ? pagina : null;
}

export function citacoesDaAula(fontes: Fonte[], imagens: Imagem[]): Citacao[] {
  const usadas = new Set<string>();
  return fontes.map((fonte) => {
    const pagina = paginaWiki(fonte.id, "wiki-");
    const daPagina = pagina
      ? imagens.find((imagem) => paginaWiki(imagem.id, "img-") === pagina && !usadas.has(imagem.url))
      : undefined;
    const solta = !pagina
      ? imagens.find((imagem) => !paginaWiki(imagem.id, "img-") && !usadas.has(imagem.url))
      : undefined;
    const imagem = daPagina ?? solta ?? null;
    if (imagem) usadas.add(imagem.url);
    return { fonte, imagem };
  });
}

export function urlDaImagem(url: string): string {
  return `/api/imagem?src=${encodeURIComponent(url)}`;
}
