import path from "node:path";
import { appendFile, mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { caminhoDoCaderno } from "@/lib/diario/arquivo";
import { cifrar, cifrarBytes, decifrar, decifrarBytes } from "@/lib/diario/cifra";
import { ehMateria, type IdMateria } from "@/lib/vestibular/catalogo";
import { gabaritoLimpo } from "./questoes";
import {
  ANO_MAX, ANO_MIN, ID_ACERVO, LINGUAS, TAMANHO_PARTE, conteudoVazio,
  type ConteudoAcervo, type EditalExtraido, type ItemAcervo, type QuestaoAcervo, type StatusAcervo, type TipoAcervo,
} from "./tipos";

type Estado = {
  indice: ItemAcervo[] | null;
  fila: Promise<unknown>;
  filas: Map<string, Promise<unknown>>;
  versao: number;
  pasta: string | null;
  pdfs?: Map<string, Promise<Buffer | null>>;
};
type AmbienteGlobal = typeof globalThis & { __yokaLivraria?: Estado };

function estado(): Estado {
  const global = globalThis as AmbienteGlobal;
  const atual: Estado = (global.__yokaLivraria ??= { indice: null, fila: Promise.resolve(), filas: new Map(), versao: 0, pasta: null });
  const pasta = pastaDaLivraria();
  if (atual.pasta !== pasta) {
    atual.pasta = pasta;
    atual.indice = null;
    atual.pdfs?.clear();
    atual.versao += 1;
  }
  return atual;
}

export function pastaDaLivraria(): string {
  return path.join(path.dirname(caminhoDoCaderno()), "livraria");
}

function caminho(id: string, sufixo: ".bin" | ".pdf.bin"): string {
  if (!ID_ACERVO.test(id)) throw new Error("id do acervo inválido");
  return path.join(pastaDaLivraria(), `${id}${sufixo}`);
}

async function gravarAtomico(arquivo: string, dados: Buffer) {
  await mkdir(path.dirname(arquivo), { recursive: true });
  const temporario = `${arquivo}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temporario, dados);
  await rename(temporario, arquivo);
}

const TIPOS: TipoAcervo[] = ["prova", "edital"];
const STATUS: StatusAcervo[] = ["enviando", "processando", "revisar", "publicada", "falhou"];
const texto = (valor: unknown, teto: number) => (typeof valor === "string" ? valor.slice(0, teto) : "");
const inteiro = (valor: unknown, min: number, max: number) => {
  const n = Number(valor);
  return Number.isInteger(n) && n >= min && n <= max ? n : min;
};
const iso = (valor: unknown) => (typeof valor === "string" && Number.isFinite(Date.parse(valor)) ? valor : null);

export function lerItem(bruto: unknown): ItemAcervo | null {
  if (!bruto || typeof bruto !== "object") return null;
  const i = bruto as Record<string, unknown>;
  if (typeof i.id !== "string" || !ID_ACERVO.test(i.id) || !TIPOS.includes(i.tipo as TipoAcervo) || typeof i.exame !== "string") return null;
  const agora = new Date(0).toISOString();
  return {
    id: i.id,
    tipo: i.tipo as TipoAcervo,
    exame: i.exame.slice(0, 40),
    ano: inteiro(i.ano, ANO_MIN, ANO_MAX),
    rotulo: texto(i.rotulo, 60),
    status: STATUS.includes(i.status as StatusAcervo) ? (i.status as StatusAcervo) : "falhou",
    paginas: inteiro(i.paginas, 0, 10_000),
    questoes: inteiro(i.questoes, 0, 1000),
    indexadas: inteiro(i.indexadas, 0, 1000),
    temGabarito: Boolean(i.temGabarito),
    bytes: inteiro(i.bytes, 0, Number.MAX_SAFE_INTEGER),
    aviso: texto(i.aviso, 300),
    criadoEm: iso(i.criadoEm) ?? agora,
    atualizadoEm: iso(i.atualizadoEm) ?? agora,
    publicadoEm: iso(i.publicadoEm),
    por: texto(i.por, 120),
    ...(typeof i.fonte === "string" && /^[a-z0-9-]{3,40}$/.test(i.fonte) ? { fonte: i.fonte } : {}),
  };
}

async function carregarIndice(): Promise<ItemAcervo[]> {
  const atual = estado();
  if (atual.indice) return atual.indice;
  try {
    const bruto = JSON.parse(decifrar(await readFile(path.join(pastaDaLivraria(), "indice.bin")))) as { itens?: unknown };
    atual.indice = (Array.isArray(bruto.itens) ? bruto.itens : []).flatMap((item) => {
      const lido = lerItem(item);
      return lido ? [lido] : [];
    });
  } catch (erro) {
    if ((erro as NodeJS.ErrnoException).code !== "ENOENT") throw erro;
    atual.indice = [];
  }
  return atual.indice;
}

export async function listarAcervo(): Promise<ItemAcervo[]> {
  return [...(await carregarIndice())];
}

export async function itemDoAcervo(id: string): Promise<ItemAcervo | null> {
  if (!ID_ACERVO.test(id)) return null;
  return (await carregarIndice()).find((item) => item.id === id) ?? null;
}

export function alterarIndice<T>(mudar: (itens: ItemAcervo[]) => { itens: ItemAcervo[]; valor: T }): Promise<T> {
  const atual = estado();
  const proxima = atual.fila.then(async () => {
    const itens = await carregarIndice();
    const { itens: novos, valor } = mudar([...itens]);
    await gravarAtomico(path.join(pastaDaLivraria(), "indice.bin"), cifrar(JSON.stringify({ itens: novos })));
    atual.indice = novos;
    atual.versao += 1;
    return valor;
  });
  atual.fila = proxima.catch(() => {});
  return proxima;
}

export function mudarItem(id: string, mudanca: Partial<ItemAcervo> | ((item: ItemAcervo) => Partial<ItemAcervo>)): Promise<ItemAcervo | null> {
  return alterarIndice((itens) => {
    const indice = itens.findIndex((item) => item.id === id);
    if (indice < 0) return { itens, valor: null };
    const antigo = itens[indice]!;
    const parcial = typeof mudanca === "function" ? mudanca(antigo) : mudanca;
    const novo: ItemAcervo = { ...antigo, ...parcial, id: antigo.id, atualizadoEm: new Date().toISOString() };
    itens[indice] = novo;
    return { itens, valor: novo };
  });
}

export function versaoDoAcervo(): number {
  return estado().versao;
}

function lerQuestaoAcervo(bruto: unknown): QuestaoAcervo | null {
  if (!bruto || typeof bruto !== "object") return null;
  const q = bruto as Record<string, unknown>;
  const numero = Number(q.numero);
  if (!Number.isInteger(numero) || numero < 1 || numero > 300) return null;
  const choices = (Array.isArray(q.choices) ? q.choices : []).flatMap((item) => {
    const c = (item ?? {}) as Record<string, unknown>;
    const key = texto(c.key, 2).toUpperCase();
    const label = texto(c.label, 600);
    return /^[A-E]$/.test(key) && label ? [{ key, label }] : [];
  });
  return {
    numero,
    ...(LINGUAS.includes(q.lingua as never) ? { lingua: q.lingua as QuestaoAcervo["lingua"] } : {}),
    pagina: inteiro(q.pagina, 1, 10_000),
    bruto: texto(q.bruto, 4000),
    materia: ehMateria(q.materia) ? q.materia : "",
    tema: texto(q.tema, 80),
    stem: texto(q.stem, 4000),
    choices,
    figura: Boolean(q.figura),
  };
}

function lerEdital(bruto: unknown): EditalExtraido | null {
  if (!bruto || typeof bruto !== "object") return null;
  const e = bruto as Record<string, unknown>;
  const temas: Partial<Record<IdMateria, string[]>> = {};
  for (const [materia, lista] of Object.entries((e.temas ?? {}) as Record<string, unknown>)) {
    if (!ehMateria(materia) || !Array.isArray(lista)) continue;
    const limpos = lista.flatMap((tema) => (typeof tema === "string" && tema.trim() ? [tema.trim().slice(0, 80)] : [])).slice(0, 60);
    if (limpos.length) temas[materia] = limpos;
  }
  const obras = (Array.isArray(e.obras) ? e.obras : []).flatMap((obra) => (typeof obra === "string" && obra.trim() ? [obra.trim().slice(0, 120)] : [])).slice(0, 40);
  return { temas, obras };
}

export function lerConteudoBruto(bruto: unknown): ConteudoAcervo {
  if (!bruto || typeof bruto !== "object") return conteudoVazio();
  const c = bruto as Record<string, unknown>;
  return {
    paginas: (Array.isArray(c.paginas) ? c.paginas : []).map((pagina) => texto(pagina, 20_000)),
    questoes: (Array.isArray(c.questoes) ? c.questoes : []).flatMap((item) => {
      const lida = lerQuestaoAcervo(item);
      return lida ? [lida] : [];
    }),
    gabarito: gabaritoLimpo(c.gabarito),
    edital: lerEdital(c.edital),
  };
}

export async function lerConteudoAcervo(id: string): Promise<ConteudoAcervo | null> {
  if (!ID_ACERVO.test(id)) return null;
  try {
    return lerConteudoBruto(JSON.parse(decifrar(await readFile(caminho(id, ".bin")))));
  } catch {
    return null;
  }
}

export function alterarConteudoAcervo<T>(id: string, mudar: (conteudo: ConteudoAcervo) => { conteudo: ConteudoAcervo; valor: T }): Promise<T> {
  const atual = estado();
  const anterior = atual.filas.get(id) ?? Promise.resolve();
  const proxima = anterior.then(async () => {
    const conteudo = (await lerConteudoAcervo(id)) ?? conteudoVazio();
    const { conteudo: novo, valor } = mudar(conteudo);
    await gravarAtomico(caminho(id, ".bin"), cifrar(JSON.stringify(novo)));
    return valor;
  });
  const sossego = proxima.catch(() => {});
  atual.filas.set(id, sossego);
  void sossego.then(() => {
    if (atual.filas.get(id) === sossego) atual.filas.delete(id);
  });
  return proxima;
}

export async function gravarPdf(id: string, bytes: Buffer): Promise<void> {
  await gravarAtomico(caminho(id, ".pdf.bin"), cifrarBytes(bytes));
  estado().pdfs?.delete(id);
}

const PDFS_NA_MEMORIA = 3;

export function lerPdf(id: string): Promise<Buffer | null> {
  if (!ID_ACERVO.test(id)) return Promise.resolve(null);
  const pdfs = (estado().pdfs ??= new Map());
  const guardado = pdfs.get(id);
  if (guardado) {
    pdfs.delete(id);
    pdfs.set(id, guardado);
    return guardado;
  }
  const leitura = readFile(caminho(id, ".pdf.bin")).then((bruto) => decifrarBytes(bruto)).catch(() => null);
  pdfs.set(id, leitura);
  void leitura.then((bytes) => {
    if (!bytes && pdfs.get(id) === leitura) pdfs.delete(id);
  });
  while (pdfs.size > PDFS_NA_MEMORIA) pdfs.delete(pdfs.keys().next().value!);
  return leitura;
}

export type AlvoEnvio = "prova" | "gabarito";

function caminhoDoEnvio(id: string, alvo: AlvoEnvio): string {
  if (!ID_ACERVO.test(id)) throw new Error("id do acervo inválido");
  return path.join(pastaDaLivraria(), "envios", `${id}-${alvo}.part`);
}

export async function anexarParte(
  id: string, alvo: AlvoEnvio, parte: number, bytes: Buffer, teto: number, tamanhoParte = TAMANHO_PARTE,
): Promise<number | "fora-de-ordem" | "grande-demais"> {
  const arquivo = caminhoDoEnvio(id, alvo);
  await mkdir(path.dirname(arquivo), { recursive: true });
  const atual = parte === 0 ? 0 : await stat(arquivo).then((info) => info.size).catch(() => -1);
  if (atual < 0 || atual !== parte * tamanhoParte) return "fora-de-ordem";
  if (atual + bytes.length > teto) return "grande-demais";
  if (parte === 0) await writeFile(arquivo, bytes);
  else await appendFile(arquivo, bytes);
  return atual + bytes.length;
}

export async function lerEnvio(id: string, alvo: AlvoEnvio): Promise<Buffer | null> {
  try {
    return await readFile(caminhoDoEnvio(id, alvo));
  } catch {
    return null;
  }
}

export async function descartarEnvio(id: string, alvo: AlvoEnvio): Promise<void> {
  if (!ID_ACERVO.test(id)) return;
  await rm(caminhoDoEnvio(id, alvo), { force: true }).catch(() => {});
}

export async function apagarArquivosDoItem(id: string): Promise<void> {
  if (!ID_ACERVO.test(id)) return;
  estado().pdfs?.delete(id);
  await Promise.all([
    rm(caminho(id, ".bin"), { force: true }).catch(() => {}),
    rm(caminho(id, ".pdf.bin"), { force: true }).catch(() => {}),
    descartarEnvio(id, "prova"),
    descartarEnvio(id, "gabarito"),
  ]);
}

export function novoIdDoAcervo(): string {
  return `lv-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
}

export function esquecerLivraria() {
  const atual = estado();
  atual.indice = null;
  atual.filas.clear();
  atual.fila = Promise.resolve();
}
