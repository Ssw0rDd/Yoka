const INICIO = /^\s*\{\s*"explanation"\s*:\s*"/u;
const TETO_BRUTO = 40_000;
const TETO_VISIVEL = 16_000;
const TETO_RACIOCINIO = 8_000;

const ABRE_PENSAR = /^<think(?:ing)?>/i;
const TAG_PENSAR = /<think(?:ing)?>/i;
const FECHA_PENSAR = /<\/think(?:ing)?>/i;
const FINAL_HARMONY = /<\|channel\|>[ \t]*final\b[^<]*(?:<\|constrain\|>[^<]*)?<\|message\|>/gi;
const FINAL_SOLTO = /assistantfinal/gi;
const TOKEN_HARMONY = /<\|(?:start|end|message|channel|constrain|return|call)\|>/gi;
const CERCA_ABRE = /^```[a-z]*[ \t]*(?:\r?\n|$)/i;

const MARCAS_INICIO = /^\s*(?:\[(?:sussurro|animada|calma|curiosa|risinho)\]\s*)+/i;
const QUEM = "yoka|tutora?|assistente|assistant|ia";
const SECAO = String.raw`resposta(?: (?:final|curta|direta))?|explica[çc][ãa]o`;
const ROTULO_QUEM = new RegExp(String.raw`^#{0,6}[ \t]?(?:(\*\*|__)[ \t]?)?(?:${QUEM})[ \t]?(?:\1[ \t]?[:：]|[:：][ \t]?\1)\s*`, "iu");
const SECAO_NEGRITO = new RegExp(String.raw`^#{0,6}[ \t]?(\*\*|__)[ \t]?(?:${SECAO})[ \t]?(?:\1[ \t]?[:：]|[:：][ \t]?\1)\s*`, "iu");
const SECAO_LINHA = new RegExp(String.raw`^#{0,6}[ \t]?(?:\*\*|__)?[ \t]?(?:${SECAO})[ \t*_:：]*(?:\r?\n|$)\s*`, "iu");
const ELOGIO = new RegExp(String.raw`^(?:(\*\*|__)[ \t]?)?(?:que )?(?:ótima|otima|boa|excelente) pergunta[ \t]?[!.…]+[ \t]?\1\s*`, "iu");
const ALVOS = [
  ...["yoka", "tutor", "tutora", "assistente", "assistant", "ia"].map((quem) => `${quem}:`),
  ...["resposta", "resposta final", "resposta curta", "resposta direta", "explicação", "explicacao"].map((secao) => `${secao}:`),
  ...["ótima", "otima", "boa", "excelente"].flatMap((elogio) => [`${elogio} pergunta!`, `que ${elogio} pergunta!`]),
  "<think>",
  "<thinking>",
  "<|",
  "analysis",
];

function fimDoUltimo(texto: string, marca: RegExp): number {
  let fim = -1;
  for (const achado of texto.matchAll(marca)) fim = achado.index + achado[0].length;
  return fim;
}

function antesDaCerca(texto: string): string {
  const cerca = texto.indexOf("```");
  return cerca < 0 ? texto : texto.slice(0, cerca);
}

function semRaciocinio(texto: string, parcial: boolean): string | null {
  let saida = texto.trimStart();
  if (ABRE_PENSAR.test(saida)) {
    const fecha = FECHA_PENSAR.exec(saida);
    if (fecha) saida = saida.slice(fecha.index + fecha[0].length).trimStart();
    else if (parcial) return null;
    else saida = saida.replace(ABRE_PENSAR, "").trimStart();
  } else {
    const regiao = antesDaCerca(saida).slice(0, TETO_RACIOCINIO);
    const fecha = FECHA_PENSAR.exec(regiao);
    const abre = TAG_PENSAR.exec(regiao);
    if (fecha && (!abre || abre.index > fecha.index)) saida = saida.slice(fecha.index + fecha[0].length).trimStart();
  }
  const final = fimDoUltimo(saida, FINAL_HARMONY);
  if (final >= 0) saida = saida.slice(final).trimStart();
  else if (parcial && saida.startsWith("<|")) return null;
  const solto = fimDoUltimo(antesDaCerca(saida), FINAL_SOLTO);
  if (solto >= 0) saida = saida.slice(solto).trimStart();
  else if (parcial && /^analysis/i.test(saida)) return null;
  return saida.replace(TOKEN_HARMONY, "").trimStart();
}

function podeVirarAbertura(texto: string): boolean {
  const comeco = texto.trimStart();
  if (comeco.length > 48 || comeco.includes("\n")) return false;
  const nucleo = comeco
    .replace(/^#{1,6}[ \t]*/, "")
    .replace(/[*_]/g, "")
    .replace(/\s+/g, " ")
    .trimEnd()
    .toLocaleLowerCase("pt-BR");
  return !nucleo || ALVOS.some((alvo) => alvo.startsWith(nucleo));
}

export function semAbertura(texto: string, parcial = false): string {
  const marcas = MARCAS_INICIO.exec(texto)?.[0] ?? "";
  const original = texto.slice(marcas.length).trimStart();
  let resto = original;
  for (let passada = 0; passada < 3; passada += 1) {
    const semPensar = semRaciocinio(resto, parcial);
    if (semPensar === null) return "";
    const limpo = semPensar
      .replace(ROTULO_QUEM, "")
      .replace(SECAO_NEGRITO, "")
      .replace(SECAO_LINHA, "")
      .replace(ELOGIO, "")
      .trimStart();
    if (limpo === resto) break;
    resto = limpo;
  }
  if (parcial && podeVirarAbertura(resto)) return "";
  if (resto === original) return texto;
  if (!resto.trim()) return parcial ? "" : texto.trim();
  return marcas ? `${marcas.trim()} ${resto}` : resto;
}

function semEmbrulho(bruto: string): string | null {
  let resto = bruto.trimStart();
  for (let passada = 0; passada < 3 && !resto.startsWith("{"); passada += 1) {
    const semPensar = semRaciocinio(resto, true);
    if (semPensar === null) return null;
    const limpo = semPensar.replace(CERCA_ABRE, "").trimStart();
    if (limpo === resto) break;
    resto = limpo;
  }
  return resto;
}

export function explicacaoParcial(bruto: string): string | null {
  const json = semEmbrulho(bruto.slice(0, TETO_BRUTO));
  const inicio = json === null ? null : INICIO.exec(json);
  if (json === null || !inicio) return null;
  const limite = json.length;
  let fim = limite;
  let escapado = false;
  let barra = -1;
  for (let i = inicio[0].length; i < limite; i += 1) {
    const caractere = json[i];
    if (escapado) {
      escapado = false;
    } else if (caractere === "\\") {
      escapado = true;
      barra = i;
    } else if (caractere === '"') {
      fim = i;
      break;
    }
  }
  if (fim === limite && barra >= 0 && (escapado || (json[barra + 1] === "u" && /^[0-9a-f]{0,3}$/i.test(json.slice(barra + 2))))) {
    fim = barra;
  }
  const trecho = json.slice(inicio[0].length, fim).replace(/\r/g, "").replace(/\n/g, "\\n").replace(/\t/g, "\\t");
  try {
    const texto: unknown = JSON.parse(`"${trecho}"`);
    if (typeof texto !== "string") return null;
    const visivel = semAbertura(texto.replace(/[\uD800-\uDBFF]$/, ""), true).slice(0, TETO_VISIVEL);
    return visivel || null;
  } catch {
    return null;
  }
}
