import dados from "./oficiais.json" with { type: "json" };

export type ParteOficial = { rotulo: string; prova: string; gabarito: string | null; nota?: string };
export type EdicaoOficial = { ano: number; acervo: string; partes: ParteOficial[] };
export type ExameOficial = { exame: string; banca: string; licenca: string | null; edicoes: EdicaoOficial[] };

type Origem = { banca: string; licenca?: string; acervo: (ano: number) => string };

const FAB = "https://www.sigc.fab.mil.br/anteriores/provas.html";

export const ORIGENS: Record<string, Origem> = {
  enem: {
    banca: "Inep/MEC",
    licenca: "CC BY-ND 3.0",
    acervo: (ano) => `https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos/${ano}`,
  },
  fuvest: {
    banca: "Fuvest",
    acervo: (ano) => (ano >= 2027 ? `https://www.fuvest.br/vestibular-${ano}/` : `https://www.fuvest.br/acervo-vestibular-${ano}/`),
  },
  unicamp: { banca: "Comvest/Unicamp", acervo: () => "https://www.comvest.unicamp.br/vestibulares-anteriores/" },
  unesp: { banca: "Unesp", acervo: () => "https://vestibular.unesp.br/portal#!/arquivo/" },
  uerj: { banca: "Uerj", acervo: () => "https://www.vestibular.uerj.br/?page_id=7069" },
  unb: { banca: "Cebraspe/UnB", acervo: () => "https://www.cebraspe.org.br/vestibulares/" },
  ita: { banca: "ITA", acervo: () => "https://www.vestibular.ita.br/provas.htm" },
  ime: { banca: "IME", acervo: () => "https://www.ime.eb.mil.br/vestibular-e-concursos/cg/provas-anteriores-cg" },
  afa: { banca: "FAB", acervo: () => FAB },
  epcar: { banca: "FAB", acervo: () => FAB },
  efomm: { banca: "Marinha do Brasil", acervo: () => "https://www.marinha.mil.br/ciaga" },
  esa: { banca: "ESA/Exército", acervo: () => "https://concursocfgs.esa.eb.mil.br/web/arquivos/provas-anteriores" },
};

export const HOSTS_OFICIAIS = new Set([
  "download.inep.gov.br",
  "www.fuvest.br",
  "www.comvest.unicamp.br",
  "vestibular.unesp.br",
  "www.vestibular.uerj.br",
  "cdn.cebraspe.org.br",
  "www.vestibular.ita.br",
  "www.ime.eb.mil.br",
  "www.sigc.fab.mil.br",
  "assets.marinha.mil.br",
  "concursocfgs.esa.eb.mil.br",
]);

export function urlOficial(texto: string): URL | null {
  let url: URL;
  try {
    url = new URL(texto);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  return HOSTS_OFICIAIS.has(url.hostname) ? url : null;
}

type Bruto = Record<string, { ano: number; partes: { rotulo: string; prova: string; gabarito: string | null; nota?: string }[] }[]>;

function montar(): ExameOficial[] {
  const brutos = dados as Bruto;
  return Object.entries(ORIGENS).flatMap(([exame, origem]) => {
    const edicoes = (brutos[exame] ?? [])
      .map((edicao) => ({
        ano: edicao.ano,
        acervo: origem.acervo(edicao.ano),
        partes: edicao.partes
          .filter((parte) => urlOficial(parte.prova))
          .map((parte) => ({ ...parte, gabarito: parte.gabarito && urlOficial(parte.gabarito) ? parte.gabarito : null })),
      }))
      .filter((edicao) => edicao.partes.length)
      .sort((a, b) => b.ano - a.ano);
    return edicoes.length ? [{ exame, banca: origem.banca, licenca: origem.licenca ?? null, edicoes }] : [];
  });
}

export const PROVAS_OFICIAIS: readonly ExameOficial[] = montar();

export function creditoDe(fonte: string | undefined): { nome: string; url: string; licenca: string | null } | null {
  const achado = fonte?.match(/^([a-z]+)-(\d{4})(?:-|$)/);
  const origem = achado && Object.hasOwn(ORIGENS, achado[1]) ? ORIGENS[achado[1]] : undefined;
  if (!achado || !origem) return null;
  return { nome: origem.banca, url: origem.acervo(Number(achado[2])), licenca: origem.licenca ?? null };
}
