// Filtros do que o modelo desenha: HTML do playground e SVG de figura e desenho.
import type { Playground } from "./types";
import { encaixarPlayground } from "./playground-document";

export const TETO_PLAYGROUND = 12_000;
export const TETO_SVG = 12_000;

// URL, iframe e qualquer pedido de rede. O exemplo roda no navegador, isolado.
const REDE = /<\/?(?:iframe|form|link|base|object|embed)\b|<meta\b[^>]*\bhttp-equiv\s*=|@import\b|\b(?:src|href|action)\s*=|\burl\s*\(|javascript:|https?:\/\/|data:\s*text\/html|\bfetch\s*\(|XMLHttpRequest|\b(?:WebSocket|EventSource|Worker|sendBeacon|RTCPeerConnection|webkitRTCPeerConnection|RTCDataChannel)\b|\b(?:stun|turns?):|\bimport\s*\(|\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b|\bdocument\.cookie\b|\bwindow\.(?:open|top|parent)\b|\btop\.location\b/i;

// Entidades numéricas viram o caractere antes da checagem: "h&#116;tps" não escapa.
function decodificarEntidades(texto: string): string {
  return texto
    .replace(/&#x([0-9a-f]{1,6});?/gi, (_, hex: string) => String.fromCodePoint(Math.min(0x10ffff, parseInt(hex, 16))))
    .replace(/&#(\d{1,7});?/g, (_, dec: string) => String.fromCodePoint(Math.min(0x10ffff, Number(dec))))
    .replace(/&colon;/gi, ":")
    .replace(/&sol;/gi, "/")
    .replace(/&lpar;/gi, "(")
    .replace(/&newline;|&tab;/gi, "");
}

export function recusaDoPlayground(bruto: { title?: string; html?: string } | null | undefined): "vazio" | "teto" | "rede" | null {
  const html = bruto?.html?.trim() ?? "";
  if (!html) return "vazio";
  if (html.length > TETO_PLAYGROUND) return "teto";
  if (REDE.test(html) || REDE.test(decodificarEntidades(html))) return "rede";
  return null;
}

export function limparPlayground(bruto: { title?: string; html?: string } | null | undefined): Playground | null {
  if (recusaDoPlayground(bruto)) return null;
  const html = bruto?.html?.trim() ?? "";
  const title = (bruto?.title ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  return { title: title || "Exemplo", html };
}

// SVG desenhado pela IA. Ele só aparece como <img src="data:image/svg+xml">: ali o navegador
// não roda script nem busca rede. Mesmo assim a lista é fechada, como segunda barreira.
const TAGS_SVG = new Set([
  "svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon",
  "text", "tspan", "title", "desc", "defs", "marker", "clippath", "mask", "pattern", "symbol", "use",
  "style", "animate", "animatetransform", "animatemotion", "set", "mpath",
]);

// Os dois namespaces do SVG são o único endereço aceito: sem eles a imagem não desenha.
const NAMESPACES = /\sxmlns(?::xlink)?\s*=\s*(["'])http:\/\/www\.w3\.org\/(?:2000\/svg|1999\/xlink)\1/g;

export type RecusaSvg = "vazio" | "teto" | "forma" | "marca" | "evento" | "endereco" | "estilo";

export function recusaDoSvg(bruto: string | null | undefined): RecusaSvg | null {
  const svg = bruto?.trim() ?? "";
  if (!svg) return "vazio";
  if (svg.length > TETO_SVG) return "teto";
  if (!/^<svg[\s>]/i.test(svg) || !/<\/svg>\s*$/i.test(svg)) return "forma";
  const plano = decodificarEntidades(svg).replace(NAMESPACES, "");
  if (/<!|<\?/.test(plano)) return "marca";
  for (const marca of plano.matchAll(/<\s*\/?\s*([a-zA-Z][\w:.-]*)/g)) {
    if (!TAGS_SVG.has(marca[1]!.toLowerCase())) return "marca";
  }
  if (/\son[a-z]+\s*=/i.test(plano)) return "evento";
  // "Data: 1789" num rótulo é texto; "data:image/png" é endereço.
  if (/javascript:|vbscript:|data:\s*[a-z]+\/|https?:|\/\/|file:/i.test(plano)) return "endereco";
  // Só referência interna: marker-end="url(#seta)", href="#forma".
  if (/\burl\s*\(\s*(?!['"]?#)/i.test(plano)) return "endereco";
  for (const href of plano.matchAll(/\b(?:xlink:)?href\s*=\s*(["']?)([^"'\s>]*)/gi)) {
    if (!href[2]!.startsWith("#")) return "endereco";
  }
  if (/@import|@font-face|expression\s*\(|behavior\s*:|-moz-binding/i.test(plano)) return "estilo";
  return null;
}

export function limparSvg(bruto: string | null | undefined): string | null {
  return recusaDoSvg(bruto) ? null : bruto!.trim();
}

// A figura é um SVG. Script, evento e endereço ficam de fora; animação curta é permitida.
export function limparFigura(bruto: string | null | undefined): string | null {
  return limparSvg(bruto);
}

// Num data: URL o SVG é XML: sem namespace o navegador não desenha nada.
export function comNamespace(svg: string): string {
  let saida = svg;
  if (!/^<svg[^>]*\sxmlns\s*=/i.test(saida)) saida = saida.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  if (/xlink:href/i.test(saida) && !/^<svg[^>]*\sxmlns:xlink\s*=/i.test(saida)) {
    saida = saida.replace(/^<svg/i, '<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
  }
  return saida;
}

export function svgComoImagem(bruto: string | null | undefined): string | null {
  const svg = limparSvg(bruto);
  return svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(comNamespace(svg))}` : null;
}

// Texto alternativo do desenho: <title> do próprio SVG, se houver.
export function tituloDoSvg(svg: string): string {
  const titulo = /<title[^>]*>([^<]{1,160})<\/title>/i.exec(svg)?.[1] ?? "";
  return titulo.replace(/\s+/g, " ").trim();
}

// Contrato para o cliente: o HTML do modelo é código não confiável. O filtro acima
// só limita tamanho e recursos conhecidos; o isolamento depende do sandbox do iframe.
export function prepararPlayground(bruto: Playground | null | undefined): {
  title: string;
  sandbox: "allow-scripts";
  srcDoc: string;
} | null {
  const playground = limparPlayground(bruto);
  if (!playground) return null;
  return {
    title: playground.title,
    sandbox: "allow-scripts",
    srcDoc: encaixarPlayground(playground.html),
  };
}

// O SVG pode ser mostrado com <img src>, mas nunca inserido como HTML/SVG inline.
export function figuraComoImagem(bruto: string | null | undefined): string | null {
  return svgComoImagem(bruto);
}
