// Fontes e imagens para a aula: Brave quando há BRAVE_API_KEY, senão Wikipédia em português.
// Falha de rede vira lista vazia; só cancelamento sobe como erro.
import type { Fonte, Imagem } from "@/lib/tutor/types";
import { urlHttp } from "@/lib/rede/url";
import { CacheComPrazo } from "./cache";
import { pesquisarWikipedia } from "./wikipedia";

type Achados = { sources: Fonte[]; images: Imagem[] };

// Uma hora, até 300 consultas.
const cache = new CacheComPrazo<Achados>(60 * 60_000, 300);

export async function pesquisar(consulta: string, signal?: AbortSignal): Promise<Achados> {
  signal?.throwIfAborted();
  // Modo local de desenvolvimento não sai para a rede.
  if (process.env.KAFOX_API_KEY === "local" && process.env.NODE_ENV !== "production") {
    return { sources: [], images: [] };
  }
  const chaveCache = consulta.trim().toLowerCase();
  const guardado = cache.ler(chaveCache);
  if (guardado) return guardado;
  const achados = await pesquisarNaRede(consulta, signal);
  // Resultado vazio pode ser rede fora; não vale guardar.
  if (achados.sources.length || achados.images.length) cache.gravar(chaveCache, achados);
  return achados;
}

async function pesquisarNaRede(consulta: string, signal?: AbortSignal): Promise<Achados> {
  const chave = process.env.BRAVE_API_KEY;
  if (!chave) {
    try {
      return await pesquisarWikipedia(consulta, fetch, signal);
    } catch (erro) {
      if (signal?.aborted) throw erro;
      return { sources: [], images: [] };
    }
  }

  try {
    const q = encodeURIComponent(consulta.slice(0, 200));
    const headers = { Accept: "application/json", "X-Subscription-Token": chave };
    const webRes = await fetch(`https://api.search.brave.com/res/v1/web/search?q=${q}&count=5`, {
      headers,
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8_000)]) : AbortSignal.timeout(8_000),
    });
    const fontes: Fonte[] = [];
    if (webRes.ok) {
      const json = (await webRes.json()) as {
        web?: { results?: { title?: string; url?: string; description?: string }[] };
      };
      for (const [indice, item] of (json.web?.results ?? []).entries()) {
        const url = item.url ? urlHttp(item.url) : null;
        if (!url || !item.title) continue;
        fontes.push({
          id: `web-${indice + 1}`,
          url,
          title: item.title,
          snippet: item.description ?? "",
        });
      }
    }

    const imgRes = await fetch(`https://api.search.brave.com/res/v1/images/search?q=${q}&count=4`, {
      headers,
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8_000)]) : AbortSignal.timeout(8_000),
    });
    const imagens: Imagem[] = [];
    if (imgRes.ok) {
      const json = (await imgRes.json()) as {
        results?: { title?: string; thumbnail?: { src?: string }; properties?: { url?: string } }[];
      };
      for (const [indice, item] of (json.results ?? []).entries()) {
        const bruta = item.thumbnail?.src || item.properties?.url;
        const url = bruta ? urlHttp(bruta) : null;
        if (!url || !url.startsWith("https:")) continue;
        // "img-<número>" é da Wikipédia, onde o número é a página; aqui é só a posição.
        imagens.push({ id: `web-img-${indice + 1}`, url, title: item.title || "Imagem" });
      }
    }
    return { sources: fontes.slice(0, 5), images: imagens.slice(0, 4) };
  } catch (erro) {
    if (signal?.aborted) throw erro;
    return { sources: [], images: [] };
  }
}
