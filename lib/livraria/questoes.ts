import type { Chave, EntradaGabarito, Gabarito, Lingua, QuestaoAcervo } from "./tipos";

const TETO_BRUTO = 4000;
const MARCADOR = /^\s*QUEST[ÃA]O\s+0*(\d{1,3})\b/i;

function cabecalhos(paginas: string[]): Set<string> {
  const contagem = new Map<string, number>();
  for (const pagina of paginas) {
    const linha = pagina.split("\n")[0] ?? "";
    if (MARCADOR.test(linha)) continue;
    const primeira = chaveDeLinha(linha);
    if (primeira.length >= 6) contagem.set(primeira, (contagem.get(primeira) ?? 0) + 1);
  }
  return new Set([...contagem.entries()].filter(([, n]) => n >= 3).map(([linha]) => linha));
}

function chaveDeLinha(linha: string): string {
  return linha.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z]+/g, "");
}

const MARCADOR_ESPACADO = /^[ \t]*Q\s*U\s*E\s*S\s*T\s*[ÃA]\s*O[ \t]*\n?[ \t]*0*(\d{1,3})\b/gim;

export function juntarMarcadores(texto: string): string {
  return texto.replace(MARCADOR_ESPACADO, (_inteiro, numero: string) => `QUESTÃO ${numero}`);
}

const ACENTO_SOLTO: Record<string, string> = { "˜": "\u0303", "´": "\u0301", "ˆ": "\u0302", "`": "\u0300", "¨": "\u0308" };

export function juntarAcentos(texto: string): string {
  if (!/[˜ˆ¸]/.test(texto)) return texto;
  const compor = (_inteiro: string, acento: string, letra: string) => `${letra === "ı" ? "i" : letra}${ACENTO_SOLTO[acento]}`.normalize("NFC");
  return texto
    .replace(/([cC]) ?¸/g, (_inteiro, letra: string) => (letra === "c" ? "ç" : "Ç"))
    .replace(/ ?([˜´ˆ`¨]) ?([A-Za-zı])(?=[A-Za-zı])/g, compor)
    .replace(/([˜´ˆ`¨]) ?([A-Za-zı])/g, compor);
}

function semEspacoTrocado(texto: string): string {
  return (texto.match(/¬/g)?.length ?? 0) > 20 ? texto.replace(/¬/g, " ") : texto;
}

type Linha = { pagina: number; texto: string };
type Marca = { indice: number; numero: number; resto: string; forca: number };

function linhasDasPaginas(paginas: string[]): Linha[] {
  const topo = cabecalhos(paginas);
  const linhas: Linha[] = [];
  paginas.forEach((texto, indice) => {
    juntarMarcadores(juntarAcentos(semEspacoTrocado(texto.replace(/\r/g, "")))).split("\n").forEach((linha, posicao) => {
      if (posicao === 0 && topo.has(chaveDeLinha(linha))) return;
      linhas.push({ pagina: indice + 1, texto: linha });
    });
  });
  return linhas;
}

const NUMERO_SOLTO = /^\s*(?:\{\s*0*(\d{1,3})\s*\}|(\d{2,3})(?=\s|$))/;

function marcasDe(linhas: Linha[], marcador: RegExp): Marca[] {
  const marcas: Marca[] = [];
  linhas.forEach((linha, indice) => {
    const achado = marcador.exec(linha.texto);
    if (!achado) return;
    const resto = linha.texto.slice(achado.index + achado[0].length);
    const forca = achado[0].includes("{") ? 3 : !resto.trim() ? 2 : /^\s*[A-ZÀ-Ý“"'(]/.test(resto) ? 1 : 0;
    marcas.push({ indice, numero: Number(achado[1] ?? achado[2]), resto, forca });
  });
  return marcas;
}

function emSequencia(marcas: Marca[]): Marca[] {
  const fim = new Map<number, number>();
  const tamanho: number[] = [];
  const anterior: number[] = [];
  marcas.forEach((marca, posicao) => {
    const antes = fim.get(marca.numero - 1);
    tamanho[posicao] = antes === undefined ? 1 : tamanho[antes]! + 1;
    anterior[posicao] = antes ?? -1;
    const atual = fim.get(marca.numero);
    if (atual === undefined || tamanho[posicao]! > tamanho[atual]! || (tamanho[posicao] === tamanho[atual] && marca.forca > marcas[atual]!.forca)) {
      fim.set(marca.numero, posicao);
    }
  });
  let ultimo = -1;
  tamanho.forEach((valor, posicao) => {
    if (ultimo < 0 || valor > tamanho[ultimo]!) ultimo = posicao;
  });
  const cadeia: Marca[] = [];
  for (let posicao = ultimo; posicao >= 0; posicao = anterior[posicao]!) cadeia.unshift(marcas[posicao]!);
  return cadeia;
}

export function dividirQuestoes(paginas: string[], opcoes: { alternativas?: 4 | 5 } = {}): QuestaoAcervo[] {
  const linhas = linhasDasPaginas(paginas);
  let marcas = marcasDe(linhas, MARCADOR);
  if (marcas.length < 5) {
    const soltas = emSequencia(marcasDe(linhas, NUMERO_SOLTO));
    if (soltas.length >= 5) marcas = soltas;
  }
  const porLinha = new Map(marcas.map((marca) => [marca.indice, marca]));
  const achadas: { numero: number; pagina: number; linhas: string[] }[] = [];
  linhas.forEach((linha, indice) => {
    const marca = porLinha.get(indice);
    if (marca) {
      achadas.push({ numero: marca.numero, pagina: linha.pagina, linhas: [marca.resto.replace(/^\s*[.:–-]\s*/, "")] });
    } else if (achadas.length) {
      achadas[achadas.length - 1]!.linhas.push(linha.texto);
    }
  });
  const vistas = new Map<number, number>();
  const saida: QuestaoAcervo[] = [];
  for (const achada of achadas) {
    if (achada.numero < 1) continue;
    const vez = vistas.get(achada.numero) ?? 0;
    vistas.set(achada.numero, vez + 1);
    if (vez > 1) continue;
    const bruto = achada.linhas.join("\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, TETO_BRUTO);
    const lidas = alternativasDoBruto(bruto, opcoes.alternativas ?? 5);
    saida.push({ numero: achada.numero, pagina: achada.pagina, bruto, materia: "", tema: "", stem: lidas?.stem ?? "", choices: lidas?.choices ?? [], figura: false });
  }
  const repetidos = new Set([...vistas.entries()].filter(([, n]) => n >= 2).map(([numero]) => numero));
  const primeira = new Set<number>();
  return saida.map((questao) => {
    if (!repetidos.has(questao.numero)) return questao;
    const lingua: Lingua = primeira.has(questao.numero) ? "espanhol" : "ingles";
    primeira.add(questao.numero);
    return { ...questao, lingua };
  });
}

const FORMATOS: ((letra: string) => RegExp)[] = [
  (letra) => new RegExp(`^\\s*${letra}${letra}\\s+(?=\\S)`),
  (letra) => new RegExp(`^\\s*\\(${letra}\\)\\s*(?=\\S)`),
  (letra) => new RegExp(`^\\s*${letra.toLowerCase()}\\)\\s*(?=\\S)`),
  (letra) => new RegExp(`^\\s*${letra}\\s*\\(\\s*\\)\\s*(?=\\S)`),
  (letra) => new RegExp(`^\\s*${letra}\\s+(?=\\S)`),
];

const ALTERNATIVA_NA_LINHA = /[ \t]+(?=[B-E][ \t]?\([ \t]?\)[ \t])/g;

export function alternativasDoBruto(bruto: string, quantas: 4 | 5 = 5): { stem: string; choices: { key: string; label: string }[] } | null {
  const linhas = bruto.replace(ALTERNATIVA_NA_LINHA, "\n").split("\n");
  const letras = "ABCDE".slice(0, quantas);
  for (const formato of FORMATOS) {
    const marcas = [...letras].map(formato);
    const inicio: number[] = [];
    for (let i = 0; i < linhas.length && inicio.length < quantas; i += 1) {
      if (marcas[inicio.length]!.test(linhas[i]!)) inicio.push(i);
      else if (inicio.length === 1 && marcas[0]!.test(linhas[i]!)) inicio[0] = i;
    }
    if (inicio.length !== quantas) continue;
    const stem = linhas.slice(0, inicio[0]).join("\n").trim();
    const ultima = quantas - 1;
    const choices = inicio.map((linha, j) => {
      let pedaco = linhas.slice(linha, j < ultima ? inicio[j + 1]! : linhas.length);
      if (j === ultima) {
        const fim = pedaco.findIndex((texto, k) => k > 0 && !/^\s*[a-zà-ú0-9(,;.]/.test(texto));
        pedaco = pedaco.slice(0, fim > 0 ? Math.min(fim, 3) : Math.min(pedaco.length, 3));
      }
      const texto = pedaco.join(" ").replace(marcas[j]!, "").replace(/\s+/g, " ").trim();
      return { key: letras[j]!, label: texto.slice(0, 600) };
    });
    if (stem.length < 20 || choices.some((opcao) => !opcao.label)) continue;
    return { stem: stem.slice(0, 4000), choices };
  }
  return null;
}

const CHAVE = "([A-E]|X|\\*|ANULAD[AO])";
const LINHA = new RegExp(`^\\s*0*(\\d{1,3})\\s*[-‐‑‒–—.:)]?\\s*${CHAVE}(?:\\s+${CHAVE})?\\s*$`, "i");

function chaveLida(bruto: string): Chave {
  const valor = bruto.toUpperCase();
  return /^[A-E]$/.test(valor) ? (valor as Chave) : "X";
}

type Grupo = { numero: number; chaves: Chave[] };

const ehChave = (token: string | undefined) => Boolean(token) && (/^(?:[A-E]|X|\*)$/.test(token!) || /^anulad[ao]$/i.test(token!));

function gruposDaLinha(linha: string): Grupo[] {
  const inteira = LINHA.exec(linha);
  if (inteira) return [{ numero: Number(inteira[1]), chaves: [chaveLida(inteira[2]!), ...(inteira[3] ? [chaveLida(inteira[3])] : [])] }];
  const tokens = linha.replace(/(\d)\s*[-‐‑‒–—.:)]\s*(?=\S)/g, "$1 ").split(/[\s,;]+/).filter(Boolean);
  const grupos: Grupo[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const numero = /^0*(\d{1,3})$/.exec(tokens[i]!);
    if (!numero || !ehChave(tokens[i + 1])) continue;
    const chaves = [chaveLida(tokens[i + 1]!)];
    if (ehChave(tokens[i + 2])) chaves.push(chaveLida(tokens[i + 2]!));
    grupos.push({ numero: Number(numero[1]), chaves });
    i += chaves.length;
  }
  return grupos;
}

const RESPOSTA_PRIMEIRO = /RESPOSTA\s+GRUPO/i;

function gabaritoPorResposta(texto: string, coluna: number): Gabarito {
  const gabarito: Gabarito = {};
  for (const linha of texto.split("\n")) {
    const tokens = linha.split(/[\s,;]+/).filter(Boolean);
    for (let i = 0; i < tokens.length; i += 1) {
      if (!ehChave(tokens[i])) continue;
      const numeros: number[] = [];
      for (let j = i + 1; j < tokens.length && /^\d{1,3}$/.test(tokens[j]!); j += 1) numeros.push(Number(tokens[j]));
      if (numeros.length < 2 || numeros.length <= coluna) continue;
      const numero = numeros[coluna]!;
      const chave = chaveLida(tokens[i]!);
      if (numero >= 1 && numero <= 300 && (!gabarito[String(numero)] || chave === "X")) gabarito[String(numero)] = chave;
      i += numeros.length;
    }
  }
  return gabarito;
}

export function lerGabarito(texto: string, opcoes: { coluna?: number } = {}): Gabarito {
  const limpo = (texto ?? "").replace(/\r/g, "").slice(0, 100_000).replace(/\(\s*\*+\s*\)/g, "*");
  const coluna = opcoes.coluna ?? 0;
  if (RESPOSTA_PRIMEIRO.test(limpo)) return gabaritoPorResposta(limpo, coluna);
  const temLinguas = /INGL[ÊE]S/i.test(limpo) && /ESPANHOL/i.test(limpo);
  const gabarito: Gabarito = {};
  for (const linha of limpo.split("\n")) {
    const grupos = gruposDaLinha(linha);
    const vezes = new Map<number, number>();
    for (const grupo of grupos) vezes.set(grupo.numero, (vezes.get(grupo.numero) ?? 0) + 1);
    const vista = new Map<number, number>();
    for (const grupo of grupos) {
      const ordem = vista.get(grupo.numero) ?? 0;
      vista.set(grupo.numero, ordem + 1);
      if (vezes.get(grupo.numero)! > 1 && ordem !== coluna) continue;
      if (grupo.numero < 1 || grupo.numero > 300) continue;
      const [primeira, segunda] = grupo.chaves as [Chave, Chave | undefined];
      const chave = segunda && temLinguas ? { ingles: primeira, espanhol: segunda } : primeira;
      const chaveTexto = String(grupo.numero);
      if (!gabarito[chaveTexto] || primeira === "X") gabarito[chaveTexto] = chave;
    }
  }
  return gabarito;
}

export function gabaritoLimpo(bruto: unknown): Gabarito {
  const saida: Gabarito = {};
  if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return saida;
  for (const [chave, valor] of Object.entries(bruto as Record<string, unknown>)) {
    const numero = Number(chave);
    if (!Number.isInteger(numero) || numero < 1 || numero > 300) continue;
    if (typeof valor === "string" && /^[A-EX]$/i.test(valor.trim())) {
      saida[String(numero)] = valor.trim().toUpperCase() as Chave;
    } else if (valor && typeof valor === "object") {
      const v = valor as Record<string, unknown>;
      if (typeof v.ingles === "string" && typeof v.espanhol === "string" && /^[A-EX]$/i.test(v.ingles) && /^[A-EX]$/i.test(v.espanhol)) {
        saida[String(numero)] = { ingles: v.ingles.toUpperCase() as Chave, espanhol: v.espanhol.toUpperCase() as Chave };
      }
    }
  }
  return saida;
}

export function temLinguas(gabarito: Gabarito): boolean {
  return Object.values(gabarito).some((entrada) => typeof entrada === "object");
}

export function chaveDe(entrada: EntradaGabarito | undefined, lingua: Lingua | null): Chave | null {
  if (!entrada) return null;
  if (typeof entrada === "string") return entrada;
  return entrada[lingua ?? "ingles"];
}

export function numerosDoCartao(gabarito: Gabarito, questoes: readonly Pick<QuestaoAcervo, "numero">[]): number[] {
  const doGabarito = Object.keys(gabarito).map(Number);
  const base = doGabarito.length ? doGabarito : questoes.map((questao) => questao.numero);
  return [...new Set(base)].sort((a, b) => a - b);
}

export function questaoDoNumero(questoes: readonly QuestaoAcervo[], numero: number, lingua: Lingua | null): QuestaoAcervo | null {
  const doNumero = questoes.filter((questao) => questao.numero === numero);
  return doNumero.find((questao) => !questao.lingua || questao.lingua === (lingua ?? "ingles")) ?? doNumero[0] ?? null;
}

export function conferencia(gabarito: Gabarito, questoes: readonly QuestaoAcervo[]): { semGabarito: number[]; semQuestao: number[]; semMateria: number[] } {
  const noGabarito = new Set(Object.keys(gabarito).map(Number));
  const noPdf = new Set(questoes.map((questao) => questao.numero));
  return {
    semGabarito: [...noPdf].filter((numero) => noGabarito.size && !noGabarito.has(numero)).sort((a, b) => a - b),
    semQuestao: [...noGabarito].filter((numero) => !noPdf.has(numero)).sort((a, b) => a - b),
    semMateria: [...new Set(questoes.filter((questao) => !questao.materia).map((questao) => questao.numero))].sort((a, b) => a - b),
  };
}
