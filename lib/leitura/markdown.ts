// Markdown enxuto da aula, lido à mão: parágrafo, lista, título, cercas de código e de prática,
// e marcas inline (negrito, itálico, código, fração, potência, cor).
export type Bloco =
  | { tipo: "p"; linhas: string[] }
  | { tipo: "ul"; itens: string[] }
  | { tipo: "ol"; itens: string[] }
  | { tipo: "h"; texto: string }
  // aberto: a cerca ainda não fechou (a resposta está chegando aos pedaços).
  // Uma cerca ```pratica ainda aberta chega como codigo com linguagem "pratica",
  // aberto: true e texto vazio: a resposta não aparece enquanto o bloco chega.
  | { tipo: "codigo"; linguagem: string; texto: string; aberto?: true }
  | BlocoPratica;

// Exercício que o aluno responde na própria aula. resposta pode ter alternativas
// separadas por "|" e vários valores separados por ";" (confira com confereResposta).
export type BlocoPratica = { tipo: "pratica"; pergunta: string; resposta: string; dica?: string; explicacao?: string };

const TETO_PRATICA = { pergunta: 300, resposta: 120, dica: 400, explicacao: 400 } as const;
type ChavePratica = keyof typeof TETO_PRATICA;

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

// "pratica", "prática", "Pratica": a mesma cerca.
export function ehCercaDePratica(linguagem: string): boolean {
  return semAcento(linguagem.trim()) === "pratica";
}

// Lê o miolo da cerca: linhas "chave: valor". Linha sem chave conhecida continua
// o valor anterior (a explicação pode ter vários passos). Sem pergunta ou
// resposta, devolve null e a cerca fica como código comum.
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
  return { tipo: "pratica", pergunta, resposta, ...(dica ? { dica } : {}), ...(explicacao ? { explicacao } : {}) };
}

// Cerca inteira, fechada ou ainda chegando (vai até o fim do texto).
const CERCA_PRATICA = /^[ \t]*```[ \t]*pr[aá]tica[ \t]*\n([\s\S]*?)(?:\n[ \t]*```[ \t]*(?=\n|$)|$(?![\s\S]))/gimu;

// Troca cada cerca de prática (fechada ou chegando) pelo texto que `troca` devolver.
// null quando a cerca não tem pergunta e resposta (ou ainda não chegaram).
export function trocarPraticas(texto: string, troca: (pratica: BlocoPratica | null) => string): string {
  return texto.replace(/\r/g, "").replace(CERCA_PRATICA, (_cerca, miolo: string) => troca(lerPratica(miolo)));
}

// Texto corrido sem a resposta da prática: fica só a pergunta (voz e qualquer
// texto derivado). Cerca ainda aberta também não vaza.
export function semRespostaDePratica(texto: string): string {
  return trocarPraticas(texto, (pratica) => pratica?.pergunta ?? "");
}

// Destaque de leitura que o tutor pode usar: [vermelho]cuidado[/vermelho].
export const CORES_DESTAQUE = ["vermelho", "verde", "azul", "amarelo", "roxo", "rosa"] as const;
export type CorDestaque = (typeof CORES_DESTAQUE)[number];

// Cor que o modelo inventou fica como texto puro, sem a marca.
const CORES_IGNORADAS = ["laranja", "cinza", "preto", "branco", "red", "green", "blue", "yellow", "purple", "pink", "orange"];
const NOMES_COR = [...CORES_DESTAQUE, ...CORES_IGNORADAS].join("|");
const COR = String.raw`\[(?:${NOMES_COR})\][^\n]{1,400}?\[\/(?:${NOMES_COR})\]`;
const COR_CURTA = new RegExp(String.raw`^\[(${NOMES_COR})\]([^\n]{1,400})\[\/(${NOMES_COR})\]$`, "iu");
const MARCA_COR = new RegExp(String.raw`\[\/?(?:${NOMES_COR})\]`, "giu");

export function semMarcasDeCor(texto: string): string {
  return texto.replace(MARCA_COR, "");
}

const FRACAO_GRUPO = String.raw`\((?:[^()\n]{1,48})\)/\((?:[^()\n]{1,48})\)`;
const CONTEUDO_TEX = String.raw`(?:[^{}\n]|\{[^{}\n]{1,32}\}){1,48}`;
const FRACAO_TEX = String.raw`\\(?:dfrac|tfrac|frac)\{${CONTEUDO_TEX}\}\{${CONTEUDO_TEX}\}`;
const ATOMO_FRACAO = String.raw`(?:\d+(?:[.,]\d+)?|[\p{L}])(?:\^(?:\{[^{}\n]{1,32}\}|\([^()\n]{1,32}\)|[+-]?(?:\d+(?:[.,]\d+)?|[\p{L}])))?`;
const FRACAO_SIMPLES = String.raw`(?<![\p{L}\p{N}_/])${ATOMO_FRACAO}[ \t]*/[ \t]*${ATOMO_FRACAO}(?![\p{L}\p{N}_/])`;
const POTENCIA = String.raw`(?<![\p{L}\p{N}_])(?:[\p{L}\p{N}]+|\([^()\n]{1,32}\))\^(?:\{[^{}\n]{1,32}\}|\([^()\n]{1,32}\)|[+-]?(?:\d+(?:[.,]\d+)?|[\p{L}]))`;
// Um regex só para todas as marcas inline. Na alternância vence a primeira que casa:
// cor e fração vêm antes de potência, negrito e itálico.
const TOKEN = new RegExp(
  String.raw`(${COR}|${FRACAO_TEX}|\{\{[^{}\n]{1,40}\}/\{[^{}\n]{1,40}\}\}|${FRACAO_GRUPO}|${FRACAO_SIMPLES}|${POTENCIA}|\*\*[^*\n]+\*\*|` +
    "`[^`\\n]+`" +
    String.raw`|\*[^*\s\n][^*\n]*\*)`,
  "gu",
);

export type Pedaco =
  | { tipo: "texto"; texto: string }
  | { tipo: "negrito"; texto: string }
  | { tipo: "italico"; texto: string }
  | { tipo: "codigo"; texto: string }
  | { tipo: "fracao"; num: string; den: string }
  | { tipo: "potencia"; base: string; expoente: string }
  | { tipo: "cor"; cor: CorDestaque; texto: string };

const FRACAO = /^\{\{([^{}\n]{1,40})\}\/\{([^{}\n]{1,40})\}\}$/;
const FRACAO_TEX_CURTA = new RegExp(String.raw`^\\(?:dfrac|tfrac|frac)\{(${CONTEUDO_TEX})\}\{(${CONTEUDO_TEX})\}$`, "u");
const FRACAO_ENTRE = /^\(([^()\n]{1,48})\)\/\(([^()\n]{1,48})\)$/;
const FRACAO_CURTA = new RegExp(`^(${ATOMO_FRACAO})[ \\t]*/[ \\t]*(${ATOMO_FRACAO})$`, "u");
const POTENCIA_CURTA = /^([\p{L}\p{N}]+|\([^()\n]{1,32}\))\^(\{[^{}\n]{1,32}\}|\([^()\n]{1,32}\)|[+-]?(?:\d+(?:[.,]\d+)?|[\p{L}]))$/u;

export function lerInline(texto: string): Pedaco[] {
  return texto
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
      const fracao = FRACAO_TEX_CURTA.exec(parte) ?? FRACAO.exec(parte) ?? FRACAO_ENTRE.exec(parte);
      if (fracao) return { tipo: "fracao", num: fracao[1]!, den: fracao[2]! };
      const potencia = POTENCIA_CURTA.exec(parte);
      if (potencia) {
        const bruto = potencia[2]!;
        const expoente = bruto.startsWith("{") || bruto.startsWith("(") ? bruto.slice(1, -1) : bruto;
        return { tipo: "potencia", base: potencia[1]!, expoente };
      }
      const curta = FRACAO_CURTA.exec(parte);
      if (curta) return { tipo: "fracao", num: curta[1]!, den: curta[2]! };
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

// Cerca ```fundo (ou "fundo rosa" etc.) vira caixa de destaque colorida, não bloco de código.
export function corDoFundo(linguagem: string): "roxo" | "rosa" | "branco" | "amarelo" | null {
  const nome = linguagem.trim().toLowerCase();
  if (nome === "fundo") return "roxo";
  if (nome === "fundo rosa") return "rosa";
  if (nome === "fundo branco") return "branco";
  if (nome === "fundo amarelo") return "amarelo";
  return null;
}
// Linha em branco abre um parágrafo vazio para separar blocos; os vazios saem no fim.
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
    // Prática chegando: só o aviso de que ela vem, sem o miolo (que traz a resposta).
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
