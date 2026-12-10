import type { Fonte, Imagem } from "@/lib/tutor/types";
import { urlHttp } from "@/lib/rede/url";
import { CacheComPrazo } from "./cache";
import { pesquisarWikipedia } from "./wikipedia";

type Achados = { sources: Fonte[]; images: Imagem[] };

const cache = new CacheComPrazo<Achados>(60 * 60_000, 300);

export async function pesquisar(consulta: string, signal?: AbortSignal): Promise<Achados> {
  signal?.throwIfAborted();
  if (process.env.KAFOX_API_KEY === "local" && process.env.NODE_ENV !== "production") {
    return { sources: [], images: [] };
  }
  const chaveCache = consulta.trim().toLowerCase();
  const guardado = cache.ler(chaveCache);
  if (guardado) return guardado;
  const achados = await pesquisarNaRede(consulta, signal);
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

  const q = encodeURIComponent(consulta.slice(0, 200));
  const headers = { Accept: "application/json", "X-Subscription-Token": chave };
  const pedir = async <T>(endereco: string, ler: (json: unknown) => T[]): Promise<T[]> => {
    try {
      const resposta = await fetch(endereco, {
        headers,
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8_000)]) : AbortSignal.timeout(8_000),
      });
      return resposta.ok ? ler(await resposta.json()) : [];
    } catch (erro) {
      if (signal?.aborted) throw erro;
      return [];
    }
  };
  const [fontes, imagens] = await Promise.all([
    pedir(`https://api.search.brave.com/res/v1/web/search?q=${q}&count=5`, (bruto) => {
      const json = bruto as { web?: { results?: { title?: string; url?: string; description?: string }[] } };
      return (json.web?.results ?? []).flatMap((item, indice): Fonte[] => {
        const url = item.url ? urlHttp(item.url) : null;
        if (!url || !item.title) return [];
        return [{ id: `web-${indice + 1}`, url, title: item.title, snippet: item.description ?? "" }];
      });
    }),
    pedir(`https://api.search.brave.com/res/v1/images/search?q=${q}&count=4`, (bruto) => {
      const json = bruto as { results?: { title?: string; thumbnail?: { src?: string }; properties?: { url?: string } }[] };
      return (json.results ?? []).flatMap((item, indice): Imagem[] => {
        const origem = item.thumbnail?.src || item.properties?.url;
        const url = origem ? urlHttp(origem) : null;
        if (!url || !url.startsWith("https:")) return [];
        return [{ id: `web-img-${indice + 1}`, url, title: item.title || "Imagem" }];
      });
    }),
  ]);
  return { sources: fontes.slice(0, 5), images: imagens.slice(0, 4) };
}
