export type Bloco =
  | { tipo: "p"; linhas: string[] }
  | { tipo: "ul"; itens: string[] }
  | { tipo: "ol"; itens: string[] }
  | { tipo: "h"; texto: string }
  | { tipo: "codigo"; linguagem: string; texto: string; aberto?: true }
  | BlocoPratica;

export type AlternativaPratica = { letra: string; texto: string };
export type BlocoPratica = { tipo: "pratica"; pergunta: string; resposta: string; dica?: string; explicacao?: string; alternativas?: AlternativaPratica[] };

const TETO_PRATICA = { pergunta: 900, resposta: 120, dica: 400, explicacao: 400 } as const;
const TETO_ALTERNATIVA = 240;
const LETRAS_PRATICA = "ABCDE";

export function separarAlternativas(texto: string): { enunciado: string; alternativas: AlternativaPratica[] } | null {
  const marcas = [...texto.matchAll(/(^|\s)\(?([A-E])\)\s+/g)];
  const inicio = marcas.findIndex((marca) => marca[2] === "A");
  if (inicio < 0) return null;
  const sequencia: RegExpExecArray[] = [];
  for (const marca of marcas.slice(inicio)) {
    if (marca[2] === LETRAS_PRATICA[sequencia.length]) sequencia.push(marca as RegExpExecArray);
  }
  if (sequencia.length < 3) return null;
  const comeco = (marca: RegExpExecArray) => marca.index + marca[1]!.length;
  const enunciado = texto.slice(0, comeco(sequencia[0]!)).trim();
  const alternativas = sequencia.map((marca, i) => ({
    letra: marca[2]!,
    texto: texto.slice(marca.index + marca[0].length, i + 1 < sequencia.length ? comeco(sequencia[i + 1]!) : undefined).trim().slice(0, TETO_ALTERNATIVA).trim(),
  }));
  if (!enunciado || alternativas.some((alternativa) => !alternativa.texto)) return null;
  return { enunciado, alternativas };
}

function letraDaResposta(resposta: string, alternativas: AlternativaPratica[]): string | null {
  const letra = /^\(?([A-Ea-e])(?:\)|\.|\s|$)/.exec(resposta.trim())?.[1]?.toUpperCase();
  if (letra && alternativas.some((alternativa) => alternativa.letra === letra)) return letra;
  const alvo = semAcento(resposta).replace(/\s+/g, " ").trim();
  return alternativas.find((alternativa) => semAcento(alternativa.texto).replace(/\s+/g, " ").trim() === alvo)?.letra ?? null;
}
type ChavePratica = keyof typeof TETO_PRATICA;

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function ehCercaDePratica(linguagem: string): boolean {
  return semAcento(linguagem.trim()) === "pratica";
}

export function lerPratica(miolo: string): BlocoPratica | null {
  const campos: Partial<Record<ChavePratica, string[]>> = {};
  let atual: ChavePratica | null = null;
  for (const linha of miolo.replace(/\r/g, "").split("\n")) {
    const chave = /^\s*([\p{L} ]{3,16}?)\s*:\s?(.*)$/u.exec(linha);
    const nome = chave ? semAcento(chave[1]!.trim()) : "";
    if (chave && nome in TETO_PRATICA) {
      atual = nome as ChavePratica;
      campos[atual] = [chave[2]!.trim()];
    } else if (atual && linha.trim()) {
      campos[atual]!.push(linha.trim());
    }
  }
  const valor = (nome: ChavePratica): string => {
    const partes = campos[nome] ?? [];
    const juntas = nome === "explicacao" || nome === "dica" ? partes.join("\n") : partes.join(" ");
    return juntas.trim().slice(0, TETO_PRATICA[nome]).trim();
  };
  const pergunta = valor("pergunta");
  const resposta = valor("resposta");
  if (!pergunta || !resposta) return null;
  const dica = valor("dica");
  const explicacao = valor("explicacao");
  const extras = { ...(dica ? { dica } : {}), ...(explicacao ? { explicacao } : {}) };
  const multipla = separarAlternativas((campos.pergunta ?? []).join(" ").trim());
  const letra = multipla ? letraDaResposta(resposta, multipla.alternativas) : null;
  if (multipla && letra) {
    return { tipo: "pratica", pergunta: multipla.enunciado.slice(0, TETO_PRATICA.pergunta).trim(), resposta: letra, ...extras, alternativas: multipla.alternativas };
  }
  return { tipo: "pratica", pergunta, resposta, ...extras };
}

const CERCA_PRATICA = /^[ \t]*```[ \t]*pr[aá]tica[ \t]*\n([\s\S]*?)(?:\n[ \t]*```[ \t]*(?=\n|$)|$(?![\s\S]))/gimu;

export function trocarPraticas(texto: string, troca: (pratica: BlocoPratica | null) => string): string {
  return texto.replace(/\r/g, "").replace(CERCA_PRATICA, (_cerca, miolo: string) => troca(lerPratica(miolo)));
}

export function semRespostaDePratica(texto: string): string {
  return trocarPraticas(texto, (pratica) => pratica?.pergunta ?? "");
}

export const CORES_DESTAQUE = ["vermelho", "verde", "azul", "amarelo", "roxo", "rosa"] as const;
export type CorDestaque = (typeof CORES_DESTAQUE)[number];

const CORES_IGNORADAS = ["laranja", "cinza", "preto", "branco", "red", "green", "blue", "yellow", "purple", "pink", "orange"];
const NOMES_COR = [...CORES_DESTAQUE, ...CORES_IGNORADAS].join("|");
const COR = String.raw`\[(?:${NOMES_COR})\][^\n]{1,400}?\[\/(?:${NOMES_COR})\]`;
const COR_CURTA = new RegExp(String.raw`^\[(${NOMES_COR})\]([^\n]{1,400})\[\/(${NOMES_COR})\]$`, "iu");
const MARCA_COR = new RegExp(String.raw`\[\/?(?:${NOMES_COR})\]`, "giu");

export function semMarcasDeCor(texto: string): string {
  return texto.replace(MARCA_COR, "");
}

const SIMBOLOS_TEX: Record<string, string> = {
  pm: "±", mp: "∓", cdot: "·", times: "×", div: "÷", neq: "≠", ne: "≠", leq: "≤", le: "≤", geq: "≥", ge: "≥",
  approx: "≈", infty: "∞", to: "→", rightarrow: "→", Rightarrow: "⇒", leftarrow: "←", degree: "°", circ: "°",
  Delta: "Δ", delta: "δ", pi: "π", alpha: "α", beta: "β", gamma: "γ", theta: "θ", lambda: "λ", mu: "μ",
  sigma: "σ", Sigma: "Σ", omega: "ω", Omega: "Ω", rho: "ρ", phi: "φ", varphi: "φ", epsilon: "ε", in: "∈",
};
const SIMBOLO_TEX = new RegExp(String.raw`\\(${Object.keys(SIMBOLOS_TEX).join("|")})(?![a-zA-Z])`, "g");

export function normalizarTex(texto: string): string {
  if (!/[\\$]/.test(texto)) return texto;
  let saida = texto
    .replace(/\$\$/g, "")
    .replace(/(?<![\p{L}\p{N}])\$(?!\s)([^$\n]{1,160}?)(?<!\s)\$/gu, (inteiro, miolo: string) => (/[\\^_{}=+]/.test(miolo) ? miolo : inteiro))
    .replace(/\\[()[\]]/g, "")
    .replace(/\\(?:left|right)(?![a-zA-Z])/g, "")
    .replace(/\\(?:text|mathrm|mathbf|operatorname|mbox)\{([^{}\n]*)\}/g, "$1")
    .replace(/\\[,;:! ]/g, " ")
    .replace(/\\%/g, "%");
  for (let volta = 0; volta < 4 && /\\sqrt/.test(saida); volta++) {
    saida = saida.replace(/\\sqrt(?:\[[^\]\n]{1,8}\])?\{([^{}\n]*(?:\{[^{}\n]*\}[^{}\n]*)*)\}/g, (_inteiro, miolo: string) =>
      /^[\p{L}\p{N}]+$/u.test(miolo) ? `√${miolo}` : `√(${miolo})`,
    );
  }
  return saida.replace(SIMBOLO_TEX, (_inteiro, nome: string) => SIMBOLOS_TEX[nome] ?? "");
}

const EXPOENTE = String.raw`\^(?:\{[^{}\n]{1,32}\}|\([^()\n]{1,32}\)|[+-]?(?:\d+(?:[.,]\d+)?|[\p{L}]))`;
const GRUPO = String.raw`\((?:[^()\n]|\([^()\n]{0,40}\)){1,60}\)`;
const CONTEUDO_TEX = String.raw`(?:[^{}\n]|\{[^{}\n]{1,32}\}){1,48}`;
const FRACAO_TEX = String.raw`\\(?:dfrac|tfrac|frac)\{${CONTEUDO_TEX}\}\{${CONTEUDO_TEX}\}`;
const ATOMO_FRACAO = String.raw`√?(?:\d+(?:[.,]\d+)?[\p{L}]{0,2}|[\p{L}])(?:${EXPOENTE})?`;
const LADO_FRACAO = String.raw`(?:√?${GRUPO}(?:${EXPOENTE})?|${ATOMO_FRACAO})`;
const FRACAO_LIVRE = String.raw`(?<![\p{L}\p{N}_/)])${LADO_FRACAO}[ \t]*/[ \t]*${LADO_FRACAO}(?![\p{L}\p{N}_/(])`;
const RAIZ = String.raw`√(?:${GRUPO}|[\p{L}\p{N}]+(?:[.,]\d+)?)`;
const POTENCIA = String.raw`(?<![\p{L}\p{N}_])(?:[\p{L}\p{N}]+|\([^()\n]{1,32}\))${EXPOENTE}`;
const TOKEN = new RegExp(
  String.raw`(${COR}|${FRACAO_TEX}|\{\{[^{}\n]{1,60}\}/\{[^{}\n]{1,60}\}\}|${FRACAO_LIVRE}|${RAIZ}|${POTENCIA}|\*\*[^*\n]+\*\*|` +
    "`[^`\\n]+`" +
    String.raw`|\*[^*\s\n][^*\n]*\*)`,
  "gu",
);

function semParenteses(lado: string): string {
  if (!lado.startsWith("(") || !lado.endsWith(")")) return lado;
  let fundo = 0;
  for (let i = 0; i < lado.length; i++) {
    if (lado[i] === "(") fundo++;
    else if (lado[i] === ")") fundo--;
    if (fundo === 0 && i < lado.length - 1) return lado;
  }
  return lado.slice(1, -1).trim();
}

export type Pedaco =
  | { tipo: "texto"; texto: string }
  | { tipo: "negrito"; texto: string }
  | { tipo: "italico"; texto: string }
  | { tipo: "codigo"; texto: string }
  | { tipo: "fracao"; num: string; den: string }
  | { tipo: "potencia"; base: string; expoente: string }
  | { tipo: "raiz"; texto: string }
  | { tipo: "cor"; cor: CorDestaque; texto: string };

const FRACAO = /^\{\{([^{}\n]{1,60})\}\/\{([^{}\n]{1,60})\}\}$/;
const FRACAO_TEX_CURTA = new RegExp(String.raw`^\\(?:dfrac|tfrac|frac)\{(${CONTEUDO_TEX})\}\{(${CONTEUDO_TEX})\}$`, "u");
const FRACAO_LIVRE_CURTA = new RegExp(String.raw`^(${LADO_FRACAO})[ \t]*/[ \t]*(${LADO_FRACAO})$`, "u");
const RAIZ_CURTA = new RegExp(String.raw`^√(${GRUPO}|[\p{L}\p{N}]+(?:[.,]\d+)?)$`, "u");
const POTENCIA_CURTA = /^([\p{L}\p{N}]+|\([^()\n]{1,32}\))\^(\{[^{}\n]{1,32}\}|\([^()\n]{1,32}\)|[+-]?(?:\d+(?:[.,]\d+)?|[\p{L}]))$/u;

export function lerInline(texto: string): Pedaco[] {
  return normalizarTex(texto)
    .split(TOKEN)
    .filter(Boolean)
    .map((parte): Pedaco => {
      const cor = COR_CURTA.exec(parte);
      if (cor) {
        const abre = cor[1]!.toLowerCase();
        const fecha = cor[3]!.toLowerCase();
        if (abre !== fecha) return { tipo: "texto", texto: parte };
        if ((CORES_DESTAQUE as readonly string[]).includes(abre)) return { tipo: "cor", cor: abre as CorDestaque, texto: cor[2]! };
        return { tipo: "texto", texto: cor[2]! };
      }
      const fracao = FRACAO_TEX_CURTA.exec(parte) ?? FRACAO.exec(parte);
      if (fracao) return { tipo: "fracao", num: fracao[1]!.trim(), den: fracao[2]!.trim() };
      const livre = FRACAO_LIVRE_CURTA.exec(parte);
      if (livre) return { tipo: "fracao", num: semParenteses(livre[1]!), den: semParenteses(livre[2]!) };
      const raiz = RAIZ_CURTA.exec(parte);
      if (raiz) return { tipo: "raiz", texto: semParenteses(raiz[1]!) };
      const potencia = POTENCIA_CURTA.exec(parte);
      if (potencia) {
        const bruto = potencia[2]!;
        const expoente = bruto.startsWith("{") || bruto.startsWith("(") ? bruto.slice(1, -1) : bruto;
        return { tipo: "potencia", base: potencia[1]!, expoente };
      }
      if (parte.length > 4 && parte.startsWith("**") && parte.endsWith("**")) {
        return { tipo: "negrito", texto: parte.slice(2, -2) };
      }
      if (parte.length > 2 && parte.startsWith("`") && parte.endsWith("`")) {
        return { tipo: "codigo", texto: parte.slice(1, -1) };
      }
      if (parte.length > 2 && parte.startsWith("*") && parte.endsWith("*")) {
        return { tipo: "italico", texto: parte.slice(1, -1) };
      }
      return { tipo: "texto", texto: parte };
    });
}

export function corDoFundo(linguagem: string): "roxo" | "rosa" | "branco" | "amarelo" | null {
  const nome = linguagem.trim().toLowerCase();
  if (nome === "fundo") return "roxo";
  if (nome === "fundo rosa") return "rosa";
  if (nome === "fundo branco") return "branco";
  if (nome === "fundo amarelo") return "amarelo";
  return null;
}
export function lerMarkdown(bruto: string): Bloco[] {
  const saida: Bloco[] = [];
  let codigo: { linguagem: string; linhas: string[] } | null = null;

  for (const bruta of bruto.replace(/\r/g, "").split("\n")) {
    if (codigo) {
      if (/^```\s*$/.test(bruta.trim())) {
        const texto = codigo.linhas.join("\n");
        const pratica = ehCercaDePratica(codigo.linguagem) ? lerPratica(texto) : null;
        saida.push(pratica ?? { tipo: "codigo", linguagem: codigo.linguagem, texto });
        codigo = null;
      } else {
        codigo.linhas.push(bruta);
      }
      continue;
    }

    const cerca = /^```\s*([^`]{0,24})\s*$/.exec(bruta.trim());
    if (cerca) {
      codigo = { linguagem: (cerca[1] ?? "").trim(), linhas: [] };
      continue;
    }

    const linha = bruta.trimEnd();
    const ultimo = saida.at(-1);
    if (!linha.trim()) {
      saida.push({ tipo: "p", linhas: [] });
      continue;
    }
    const titulo = /^#{1,4}\s+(.*)$/.exec(linha.trim());
    if (titulo) {
      saida.push({ tipo: "h", texto: titulo[1]! });
      continue;
    }
    const marcador = /^\s*[-*•]\s+(.*)$/.exec(linha);
    if (marcador) {
      if (ultimo?.tipo === "ul") ultimo.itens.push(marcador[1]!);
      else saida.push({ tipo: "ul", itens: [marcador[1]!] });
      continue;
    }
    const numero = /^\s*\d+[.)]\s+(.*)$/.exec(linha);
    if (numero) {
      if (ultimo?.tipo === "ol") ultimo.itens.push(numero[1]!);
      else saida.push({ tipo: "ol", itens: [numero[1]!] });
      continue;
    }
    if (ultimo?.tipo === "p") ultimo.linhas.push(linha.trim());
    else saida.push({ tipo: "p", linhas: [linha.trim()] });
  }

  if (codigo) {
    const pratica = ehCercaDePratica(codigo.linguagem);
    saida.push({
      tipo: "codigo",
      linguagem: pratica ? "pratica" : codigo.linguagem,
      texto: pratica ? "" : codigo.linhas.join("\n"),
      aberto: true,
    });
  }
  return saida.filter((bloco) => bloco.tipo !== "p" || bloco.linhas.length > 0);
}
