import path from "node:path";
import { appendFile, mkdir, readFile, rename } from "node:fs/promises";
import { registroLido, type Registro, type TipoLog } from "@/lib/admin/log";
import { cifrar, decifrar } from "./cifra";

// Retenção dos registros: o que vier primeiro entre 20 mil eventos e 90 dias.
// 20 mil eventos cifrados ocupam por volta de 5 MB e cabem na memória do processo;
// 90 dias cobrem um ciclo de cobrança com folga e o suporte de um trimestre.
export const LIMITE_REGISTROS = 20_000;
export const PRAZO_REGISTROS_MS = 90 * 86_400_000;

// Quantos eventos velhos podem sobrar no arquivo antes de reescrevê-lo enxuto.
const FOLGA_MINIMA = 1_000;
// Eventos por linha cifrada quando o arquivo é reescrito.
const POR_LINHA = 1_000;

type Opcoes = { limite?: number; prazoMs?: number; agora?: () => number };

export function caminhoDosRegistros(caderno: string) {
  return `${caderno}.registros`;
}

// Mantém a ordem cronológica e corta pelo prazo e pelo teto, nessa ordem.
export function reterRegistros(itens: Registro[], agora = Date.now(), limite = LIMITE_REGISTROS, prazoMs = PRAZO_REGISTROS_MS): Registro[] {
  const corte = agora - prazoMs;
  let inicio = 0;
  while (inicio < itens.length && Date.parse(itens[inicio]!.em) < corte) inicio += 1;
  inicio = Math.max(inicio, itens.length - limite);
  return inicio > 0 ? itens.slice(inicio) : itens;
}

function linhaCifrada(lote: Registro[]): string {
  return `${cifrar(JSON.stringify(lote)).toString("base64")}\n`;
}

function lerLinhas(bruto: string): { itens: Registro[]; noArquivo: number } {
  const itens: Registro[] = [];
  let noArquivo = 0;
  for (const linha of bruto.split("\n")) {
    const limpa = linha.trim();
    if (!limpa) continue;
    let lote: unknown;
    try {
      lote = JSON.parse(decifrar(Buffer.from(limpa, "base64")));
    } catch {
      // Linha cortada por queda no meio da escrita: o resto do arquivo continua valendo.
      continue;
    }
    if (!Array.isArray(lote)) continue;
    noArquivo += lote.length;
    for (const bruto of lote) {
      const registro = registroLido(bruto);
      if (registro) itens.push(registro);
    }
  }
  return { itens, noArquivo };
}

// Registros ficam fora do caderno principal, num arquivo só de acréscimo.
// Cada lote vira uma linha cifrada; o caderno não é reescrito por causa de um log.
export class DiarioRegistros {
  private itens: Registro[];
  private porUsuario = new Map<string, Registro[]>();
  private pendentes: Registro[] = [];
  private reescrever = false;
  private agendado = false;
  private pastaPronta = false;
  private fila: Promise<void> = Promise.resolve();
  private ultima: Promise<void> = Promise.resolve();
  private readonly limite: number;
  private readonly prazoMs: number;
  private readonly relogio: () => number;
  private readonly arquivo: string;
  private noArquivo: number;

  constructor(arquivo: string, iniciais: Registro[] = [], noArquivo = 0, opcoes: Opcoes = {}) {
    this.arquivo = arquivo;
    this.noArquivo = noArquivo;
    this.limite = opcoes.limite ?? LIMITE_REGISTROS;
    this.prazoMs = opcoes.prazoMs ?? PRAZO_REGISTROS_MS;
    this.relogio = opcoes.agora ?? Date.now;
    this.itens = reterRegistros(iniciais, this.relogio(), this.limite, this.prazoMs).slice();
    this.reindexar();
  }

  static async abrir(arquivo: string, legados: Registro[] = [], opcoes: Opcoes = {}): Promise<DiarioRegistros> {
    let bruto = "";
    try {
      bruto = await readFile(arquivo, "utf8");
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code !== "ENOENT") throw erro;
    }
    const lidos = lerLinhas(bruto);
    // `legados` vêm do caderno antigo; os que ainda não estão no arquivo entram e forçam uma reescrita.
    let itens = lidos.itens;
    const vistos = new Set(itens.map((item) => item.id));
    const novos = legados.flatMap((item) => {
      const registro = registroLido(item);
      return registro && !vistos.has(registro.id) ? [registro] : [];
    });
    if (novos.length) itens = [...itens, ...novos].sort((a, b) => Date.parse(a.em) - Date.parse(b.em));
    const diario = new DiarioRegistros(arquivo, itens, lidos.noArquivo, opcoes);
    if (novos.length) {
      diario.reescrever = true;
      diario.agendar();
    }
    return diario;
  }

  get total() {
    return this.itens.length;
  }

  adicionar(registro: Registro) {
    this.itens.push(registro);
    if (registro.userId) this.listaDe(registro.userId).push(registro);
    this.pendentes.push(registro);
    this.podar();
    this.agendar();
  }

  // Do mais novo ao mais velho, cópia rasa.
  recentes(limite = this.itens.length): Registro[] {
    const saida: Registro[] = [];
    for (let i = this.itens.length - 1; i >= 0 && saida.length < limite; i -= 1) saida.push(this.itens[i]!);
    return saida;
  }

  // Registros de uma pessoa em ordem cronológica, sem varrer a lista inteira.
  doUsuario(userId: string): readonly Registro[] {
    return this.porUsuario.get(userId) ?? [];
  }

  contarPorTipo(desde: number): Partial<Record<TipoLog, number>> {
    const contagem: Partial<Record<TipoLog, number>> = {};
    for (let i = this.itens.length - 1; i >= 0; i -= 1) {
      const item = this.itens[i]!;
      if (Date.parse(item.em) < desde) break;
      contagem[item.tipo] = (contagem[item.tipo] ?? 0) + 1;
    }
    return contagem;
  }

  // Registros de um tipo desde `desde` (ms), em ordem cronológica. Para no primeiro mais velho.
  doTipoDesde(tipo: TipoLog, desde: number): Registro[] {
    const saida: Registro[] = [];
    for (let i = this.itens.length - 1; i >= 0; i -= 1) {
      const item = this.itens[i]!;
      if (Date.parse(item.em) < desde) break;
      if (item.tipo === tipo) saida.push(item);
    }
    return saida.reverse();
  }

  ultimo(): Registro | undefined {
    return this.itens.at(-1);
  }

  maisAntigo(): Registro | undefined {
    return this.itens[0];
  }

  // Registros a partir de `instante` (ms), em ordem cronológica. A lista já está em ordem,
  // então uma busca binária acha o começo sem varrer os 20 mil itens.
  desde(instante: number): Registro[] {
    let baixo = 0;
    let alto = this.itens.length;
    while (baixo < alto) {
      const meio = (baixo + alto) >>> 1;
      if (Date.parse(this.itens[meio]!.em) < instante) baixo = meio + 1;
      else alto = meio;
    }
    return this.itens.slice(baixo);
  }

  get limiteItens() {
    return this.limite;
  }

  // Desfaz o que entrou depois de `marca` (quando a gravação do painel falha).
  descartarDepois(marca: Registro | undefined) {
    const indice = marca ? this.itens.lastIndexOf(marca) : -1;
    if (marca && indice < 0) return;
    const removidos = new Set(this.itens.slice(indice + 1));
    if (!removidos.size) return;
    this.itens = this.itens.slice(0, indice + 1);
    const naFila = this.pendentes.filter((item) => removidos.has(item));
    this.pendentes = this.pendentes.filter((item) => !removidos.has(item));
    this.reindexar();
    if (naFila.length < removidos.size) {
      this.reescrever = true;
      this.agendar();
    }
  }

  // Remove de vez (memória e disco) os registros que não passam no filtro.
  remover(manter: (registro: Registro) => boolean): Promise<void> {
    const antes = this.itens.length;
    this.itens = this.itens.filter(manter);
    this.pendentes = this.pendentes.filter(manter);
    if (this.itens.length === antes) return this.gravado();
    this.reindexar();
    this.reescrever = true;
    this.agendar();
    return this.gravado();
  }

  gravado(): Promise<void> {
    return this.ultima;
  }

  private listaDe(userId: string): Registro[] {
    let lista = this.porUsuario.get(userId);
    if (!lista) {
      lista = [];
      this.porUsuario.set(userId, lista);
    }
    return lista;
  }

  private reindexar() {
    this.porUsuario = new Map();
    for (const item of this.itens) if (item.userId) this.listaDe(item.userId).push(item);
  }

  private podar() {
    const corte = this.relogio() - this.prazoMs;
    let cortar = Math.max(0, this.itens.length - this.limite);
    while (cortar < this.itens.length && Date.parse(this.itens[cortar]!.em) < corte) cortar += 1;
    if (!cortar) return;
    const saem = this.itens.splice(0, cortar);
    for (const item of saem) {
      if (!item.userId) continue;
      const lista = this.porUsuario.get(item.userId);
      // Os mais velhos de cada pessoa estão no começo da lista dela.
      if (lista?.[0] === item) lista.shift();
      if (lista && !lista.length) this.porUsuario.delete(item.userId);
    }
    const saiu = new Set(saem);
    if (this.pendentes.some((item) => saiu.has(item))) this.pendentes = this.pendentes.filter((item) => !saiu.has(item));
  }

  // Lotes do mesmo instante viram uma linha; uma escrita por vez.
  private agendar() {
    if (this.agendado) return;
    this.agendado = true;
    const gravacao = this.fila.then(() => this.descarregar());
    this.ultima = gravacao;
    this.fila = gravacao.catch(() => {});
  }

  private async prepararPasta() {
    if (this.pastaPronta) return;
    await mkdir(path.dirname(this.arquivo), { recursive: true });
    this.pastaPronta = true;
  }

  private async descarregar() {
    this.agendado = false;
    const folga = Math.max(FOLGA_MINIMA, Math.floor(this.limite / 4));
    // Reescreve inteiro quando há remoção pendente ou quando o arquivo acumulou eventos já podados demais.
    if (this.reescrever || this.noArquivo + this.pendentes.length - this.itens.length > folga) {
      await this.compactar();
      return;
    }
    const lote = this.pendentes;
    if (!lote.length) return;
    this.pendentes = [];
    try {
      await this.prepararPasta();
      await appendFile(this.arquivo, linhaCifrada(lote));
      this.noArquivo += lote.length;
    } catch (erro) {
      // Fica na fila para a próxima tentativa; o processo segue.
      this.pendentes = [...lote, ...this.pendentes];
      throw erro;
    }
  }

  private async compactar() {
    const retrato = this.itens.slice();
    const pendentesAntes = this.pendentes;
    this.pendentes = [];
    this.reescrever = false;
    try {
      await this.prepararPasta();
      const temporario = `${this.arquivo}.tmp`;
      let corpo = "";
      for (let i = 0; i < retrato.length; i += POR_LINHA) corpo += linhaCifrada(retrato.slice(i, i + POR_LINHA));
      // appendFile com "w" troca o conteúdo sem passar pelo writeFile do caderno.
      await appendFile(temporario, corpo, { flag: "w" });
      await rename(temporario, this.arquivo);
      this.noArquivo = retrato.length;
    } catch (erro) {
      this.reescrever = true;
      const naoGravados = new Set(this.itens);
      this.pendentes = [...pendentesAntes, ...this.pendentes].filter((item) => naoGravados.has(item));
      throw erro;
    }
  }
}
