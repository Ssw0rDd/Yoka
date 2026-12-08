import type { Playground } from "./types";
import { encaixarPlayground } from "./playground-document";

export const TETO_PLAYGROUND = 12_000;
export const TETO_SVG = 12_000;

const REDE = /<\/?(?:iframe|form|link|base|object|embed)\b|<meta\b[^>]*\bhttp-equiv\s*=|@import\b|\b(?:src|href|action)\s*=|\burl\s*\(|javascript:|https?:\/\/|data:\s*text\/html|\bfetch\s*\(|XMLHttpRequest|\b(?:WebSocket|EventSource|Worker|sendBeacon|RTCPeerConnection|webkitRTCPeerConnection|RTCDataChannel)\b|\b(?:stun|turns?):|\bimport\s*\(|\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b|\bdocument\.cookie\b|\bwindow\.(?:open|top|parent)\b|\btop\.location\b/i;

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

export function ajeitarPlayground(html: string): string {
  return html
    .replace(/<!doctype[^>]*>/gi, "")
    .replace(/<\/?(?:html|head|body)\b[^>]*>/gi, "")
    .replace(/<meta\b[^>]*>/gi, "")
    .replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, "")
    .replace(/\bmax-height\s*:\s*[\d.]+\s*[dsl]?vh/gi, "max-height:none")
    .replace(/\b(min-height|height)\s*:\s*[\d.]+\s*[dsl]?vh/gi, "$1:auto")
    .replace(/\b(max-width|min-width|width)\s*:\s*[\d.]+\s*[dsl]?vw/gi, "$1:100%")
    .replace(/\bposition\s*:\s*fixed/gi, "position:relative")
    .trim();
}

export function limparPlayground(bruto: { title?: string; html?: string } | null | undefined): Playground | null {
  if (recusaDoPlayground(bruto)) return null;
  const html = ajeitarPlayground(bruto?.html ?? "");
  if (!html) return null;
  const title = (bruto?.title ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  return { title: title || "Exemplo", html };
}

const TAGS_SVG = new Set([
  "svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon",
  "text", "tspan", "title", "desc", "defs", "marker", "clippath", "mask", "pattern", "symbol", "use",
  "style", "animate", "animatetransform", "animatemotion", "set", "mpath",
]);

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
  if (/javascript:|vbscript:|data:\s*[a-z]+\/|https?:|\/\/|file:/i.test(plano)) return "endereco";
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

export function limparFigura(bruto: string | null | undefined): string | null {
  return limparSvg(bruto);
}

export function comNamespace(svg: string): string {
  let saida = svg;
  if (!/^<svg[^>]*\sxmlns\s*=/i.test(saida)) saida = saida.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  if (/xlink:href/i.test(saida) && !/^<svg[^>]*\sxmlns:xlink\s*=/i.test(saida)) {
    saida = saida.replace(/^<svg/i, '<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
  }
  return saida;
}

const ESTILO_DESENHO = "<style>text{font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}"
  + "line,path,polyline,polygon,rect,circle,ellipse{stroke-linecap:round;stroke-linejoin:round}</style>";

function atributoNumerico(tag: string, nome: string): number | null {
  const achado = new RegExp(`\\s${nome}\\s*=\\s*(["']?)\\s*(\\d+(?:\\.\\d+)?)(?:px)?\\s*\\1(?=[\\s/>])`, "i").exec(tag);
  return achado ? Number(achado[2]) : null;
}

export function ajeitarSvg(svg: string): string {
  const abertura = /^<svg\b[^>]*>/i.exec(svg);
  if (!abertura) return svg;
  let tag = abertura[0];
  const caixa = /\sviewBox\s*=\s*["']\s*-?[\d.]+[\s,]+-?[\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/i.exec(tag);
  const largura = atributoNumerico(tag, "width");
  const altura = atributoNumerico(tag, "height");
  if (!caixa && largura && altura) {
    tag = tag.replace(/^<svg/i, `<svg viewBox="0 0 ${largura} ${altura}"`);
  } else if (caixa && (largura === null || altura === null)) {
    tag = tag
      .replace(/\s(?:width|height)\s*=\s*(["'])[^"']*\1/gi, "")
      .replace(/^<svg/i, `<svg width="${Number(caixa[1])}" height="${Number(caixa[2])}"`);
  }
  return `${tag}${ESTILO_DESENHO}${svg.slice(abertura[0].length)}`;
}

export function svgComoImagem(bruto: string | null | undefined): string | null {
  const svg = limparSvg(bruto);
  return svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(comNamespace(ajeitarSvg(svg)))}` : null;
}

export function tituloDoSvg(svg: string): string {
  const titulo = /<title[^>]*>([^<]{1,160})<\/title>/i.exec(svg)?.[1] ?? "";
  return titulo.replace(/\s+/g, " ").trim();
}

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

export function figuraComoImagem(bruto: string | null | undefined): string | null {
  return svgComoImagem(bruto);
}
