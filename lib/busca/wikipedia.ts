// Busca na Wikipédia em português pela API do MediaWiki: até cinco páginas com o começo do artigo e miniatura.
import type { Fonte, Imagem } from "@/lib/tutor/types";
import { urlHttp } from "@/lib/rede/url";

type Pagina = {
  pageid: number;
  title: string;
  index?: number;
  extract?: string;
  fullurl?: string;
  thumbnail?: { source?: string };
};

export async function pesquisarWikipedia(
  consulta: string,
  buscar: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<{ sources: Fonte[]; images: Imagem[] }> {
  signal?.throwIfAborted();
  const parametros = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: consulta.slice(0, 200),
    gsrlimit: "5",
    prop: "extracts|pageimages|info",
    exintro: "1",
    explaintext: "1",
    exsentences: "2",
    piprop: "thumbnail",
    pithumbsize: "640",
    inprop: "url",
    format: "json",
    origin: "*",
  });
  const resposta = await buscar(`https://pt.wikipedia.org/w/api.php?${parametros}`, {
    headers: { "User-Agent": "Antes/0.1 (site de estudo)" },
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8_000)]) : AbortSignal.timeout(8_000),
  });
  if (!resposta.ok) return { sources: [], images: [] };
  const json = (await resposta.json()) as { query?: { pages?: Record<string, Pagina> } };
  // As páginas vêm num objeto por pageid; o index é a posição na busca.
  const paginas = Object.values(json.query?.pages ?? {}).sort(
    (a, b) => (a.index ?? 0) - (b.index ?? 0),
  );

  const sources: Fonte[] = [];
  const images: Imagem[] = [];
  for (const pagina of paginas) {
    const url = pagina.fullurl ? urlHttp(pagina.fullurl) : null;
    if (!url) continue;
    // Fonte e imagem levam o mesmo pageid; citacoesDaAula junta as duas por ele.
    const id = `wiki-${pagina.pageid}`;
    sources.push({
      id,
      url,
      title: pagina.title,
      snippet: (pagina.extract ?? "").trim(),
    });
    const miniatura = pagina.thumbnail?.source ? urlHttp(pagina.thumbnail.source) : null;
    if (miniatura && miniatura.startsWith("https:")) {
      images.push({ id: `img-${pagina.pageid}`, url: miniatura, title: pagina.title });
    }
  }
  return { sources: sources.slice(0, 5), images: images.slice(0, 4) };
}
