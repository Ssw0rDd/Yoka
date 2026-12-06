// Caderno: o estado inteiro do app (chats, contas, planos, pagamentos, painel) num JSON cifrado, carregado em memória.
// Toda escrita passa pela fila de persistir(); os métodos *Confirmado esperam o disco e desfazem a memória se ele falhar.
import path from "node:path";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { Diario, normalizarChat, type Chat } from "./diario";
import { cifrar, decifrar, textoClaro } from "./cifra";
import { normalizarPerfil, type Perfil } from "./perfil";
import { emailLimpo, type Conta } from "@/lib/identidade/conta";
import { instanteDaPausa } from "@/lib/identidade/pausa";
import { confereSenha, gastarSenha, gerarSenha } from "@/lib/identidade/senha";
import { emailReservadoParaAdmin } from "@/lib/admin/politica";
import { hashDoToken, novoTokenReset, PRAZO_RESET_MS, tokenResetValido } from "@/lib/identidade/reset";
import { ATIVIDADE_PADRAO, limparAtividadeVisual, limparMensagensEspera, type AtividadeVisual, type MensagensEspera } from "@/lib/tutor/presenca";
import {
  motivoLimpo,
  pessoaLivre,
  type Anuncio,
  type Auditoria,
  type CheckoutPendente,
  type CotaDia,
  type Pagamento,
  type Pessoa,
} from "@/lib/planos/pessoa";
import { acrescentarMes, diaEmSaoPaulo, planoPorId, planoVigente, precoComDesconto, type IdPlano } from "@/lib/planos/planos";
import { tetoDesafioDoDia } from "@/lib/desafio/cotas";
import { nivelDe, textoDoAnuncio } from "@/lib/admin/nivel";
import { limparManutencao, manutencaoAtiva, manutencaoVazia, type Manutencao } from "@/lib/admin/manutencao";
import { limparDesligados, MODELO_BASE, type IdModelo } from "@/lib/tutor/modelos";
import { registroDe, tipoDoLog, type Registro, type TipoLog } from "@/lib/admin/log";
import { operacaoDoUsuario } from "./operacao-usuario";
import { caminhoDosRegistros, DiarioRegistros, PRAZO_REGISTROS_MS } from "./registros";
import type { EntradaLinha } from "@/lib/admin/linha";
import { calcularMetricas, type Metricas, type Periodo } from "@/lib/admin/metricas";
import { LIMITE_EXTRAS_DIA, lerExtras, lerNotas, type ExtraDia, type NotaInterna } from "@/lib/admin/nota";

type SlotCaderno = { atual: Promise<DiarioArquivo> | null };

// Fica pendurado no process para sobreviver ao recarregamento de módulos: um caderno só por processo.
function slotCaderno(): SlotCaderno {
  const proc = process as typeof process & { __yokaCaderno?: SlotCaderno };
  if (!proc.__yokaCaderno) proc.__yokaCaderno = { atual: null };
  return proc.__yokaCaderno;
}

// Só o hash do token fica gravado. `ate` em ms.
type ResetPedido = { hash: string; userId: string; ate: number; usado: boolean };

const LIMITE_CHECKOUTS_PENDENTES = 1_000;
const LIMITE_CHECKOUTS_TERMINAIS = 1_000;
const PRAZO_CHECKOUT_TERMINAL_MS = 30 * 24 * 60 * 60_000;
// A auditoria fica no caderno porque cada ação da equipe é desfeita junto com o estado.
// 5 mil ações ocupam cerca de 700 KB e cobrem anos de uso de uma equipe pequena.
export const LIMITE_AUDITORIA = 5_000;
// Pagamentos são histórico financeiro: o teto só evita crescimento sem fim.
export const LIMITE_PAGAMENTOS = 5_000;
// Eventos que alguém de fora pode disparar à vontade têm teto por minuto e por dono.
// "modelo" é uma linha por tentativa de modelo: o teto por pessoa e minuto segura uma rajada
// sem empurrar os outros registros para fora da retenção.
const FREIO_LOG: Partial<Record<TipoLog, number>> = { "login-recusado": 20, cota: 10, modelo: 40 };

// Pendentes ficam até o teto; encerrados (expirados ou falhos) saem depois de 30 dias.
function reterCheckouts(checkouts: CheckoutPendente[], agora = Date.now()): CheckoutPendente[] {
  let pendentes = 0;
  let terminais = 0;
  return checkouts.filter((item) => {
    if (!item.situacao) return ++pendentes <= LIMITE_CHECKOUTS_PENDENTES;
    const encerrado = item.encerradoEm ? Date.parse(item.encerradoEm) : NaN;
    if (Number.isFinite(encerrado) && agora - encerrado > PRAZO_CHECKOUT_TERMINAL_MS) return false;
    return ++terminais <= LIMITE_CHECKOUTS_TERMINAIS;
  });
}

// Só aceita exatamente o formato de toISOString().
function dataIsoValida(valor: unknown): valor is string {
  if (typeof valor !== "string") return false;
  const instante = Date.parse(valor);
  return Number.isFinite(instante) && new Date(instante).toISOString() === valor;
}

type Caderno = {
  chats?: Chat[];
  perfis?: Record<string, Partial<Perfil>>;
  contas?: Conta[];
  epocas?: Record<string, number>;
  pessoas?: Pessoa[];
  cotas?: Record<string, CotaDia>;
  checkouts?: CheckoutPendente[];
  pagamentos?: Pagamento[];
  anuncio?: Anuncio | null;
  auditoria?: Auditoria[];
  eventos?: string[];
  descontos?: Descontos;
  mensagensEspera?: MensagensEspera;
  atividadeVisual?: AtividadeVisual;
  manutencao?: Manutencao;
  modelosDesligados?: IdModelo[];
  registros?: Registro[];
  recados?: Record<string, Anuncio>;
  resets?: ResetPedido[];
  notas?: Record<string, NotaInterna>;
  extras?: Record<string, ExtraDia>;
};

type Desconto = { percentual: number; ate: string | null };
type Descontos = Partial<Record<"estudo" | "foco" | "tutor", Desconto>>;
type ResultadoCadastro = { ok: true; id: string; nome: string } | { ok: false; motivo: "existe" | "invalido" | "manutencao" };

type Extra = {
  pessoas: Pessoa[];
  cotas: Record<string, CotaDia>;
  checkouts: CheckoutPendente[];
  pagamentos: Pagamento[];
  anuncio: Anuncio | null;
  auditoria: Auditoria[];
  eventos: string[];
  descontos: Descontos;
  mensagensEspera: MensagensEspera;
  atividadeVisual: AtividadeVisual;
  manutencao: Manutencao;
  modelosDesligados: IdModelo[];
  registros: Registro[];
  recados: Record<string, Anuncio>;
  resets: ResetPedido[];
  notas: Record<string, NotaInterna>;
  extras: Record<string, ExtraDia>;
};

function extraVazio(): Extra {
  return {
    pessoas: [], cotas: {}, checkouts: [], pagamentos: [], anuncio: null, auditoria: [], eventos: [],
    descontos: {}, mensagensEspera: {}, atividadeVisual: { ...ATIVIDADE_PADRAO },
    manutencao: manutencaoVazia(), modelosDesligados: [], registros: [], recados: {}, resets: [], notas: {}, extras: {},
  };
}

function lerDescontos(bruto: unknown): Descontos {
  if (!bruto || typeof bruto !== "object") return {};
  const saida: Descontos = {};
  for (const id of ["estudo", "foco", "tutor"] as const) {
    const item = (bruto as Record<string, { percentual?: unknown; ate?: unknown }>)[id];
    const percentual = Number(item?.percentual);
    if (!Number.isInteger(percentual) || percentual < 1 || percentual > 90) continue;
    saida[id] = { percentual, ate: typeof item?.ate === "string" ? item.ate : null };
  }
  return saida;
}

function lerPessoa(bruta: Pessoa): Pessoa | null {
  if (!bruta?.id) return null;
  const base = pessoaLivre(bruta);
  const plano = planoPorId(bruta.plano).id;
  return {
    ...base,
    plano,
    planoAte: typeof bruta.planoAte === "string" ? bruta.planoAte : null,
    bloqueada: Boolean(bruta.bloqueada),
    motivoBloqueio: motivoLimpo(bruta.motivoBloqueio ?? undefined),
    bloqueadaAte: typeof bruta.bloqueadaAte === "string" ? bruta.bloqueadaAte : null,
  };
}

// Leitura tolerante: item malformado é descartado sozinho, sem derrubar o caderno inteiro.
function lerCaderno(bruto: string): { chats: Chat[]; perfis: Record<string, Perfil>; contas: Conta[]; epocas: Record<string, number> } & Extra {
  const dados = JSON.parse(bruto) as Caderno;
  if (dados.chats !== undefined && !Array.isArray(dados.chats)) {
    throw new Error("Caderno ilegível.");
  }
  const perfis: Record<string, Perfil> = {};
  for (const [id, perfil] of Object.entries(dados.perfis ?? {})) {
    if (id) perfis[id] = normalizarPerfil(perfil);
  }
  const contas = (Array.isArray(dados.contas) ? dados.contas : []).flatMap((conta) => {
    const email = emailLimpo(conta?.email ?? "");
    if (!email || !conta.id || !conta.senha) return [];
    return [{ id: conta.id, email, nome: (conta.nome ?? "").trim().slice(0, 40) || "Você", senha: conta.senha }];
  });
  const epocas = Object.fromEntries(
    Object.entries(dados.epocas ?? {}).filter(([id, valor]) => id && Number.isSafeInteger(valor) && valor >= 0),
  );
  const pessoas = (dados.pessoas ?? []).flatMap((pessoa) => {
    const limpa = lerPessoa(pessoa);
    return limpa ? [limpa] : [];
  });
  return {
    chats: (dados.chats ?? []).map(normalizarChat),
    perfis,
    contas,
    epocas,
    pessoas,
    cotas: dados.cotas ?? {},
    checkouts: (dados.checkouts ?? []).flatMap((item) =>
      item?.id && item.chave && item.userId && item.plano
        ? [{
          ...item,
          situacao: item.situacao === "expired" || item.situacao === "failed" ? item.situacao : undefined,
          encerradoEm: dataIsoValida(item.encerradoEm) ? item.encerradoEm : undefined,
        }]
        : [],
    ),
    pagamentos: dados.pagamentos ?? [],
    anuncio: dados.anuncio?.id && dados.anuncio.texto
      ? { id: dados.anuncio.id, texto: dados.anuncio.texto, ate: dados.anuncio.ate, nivel: nivelDe((dados.anuncio as Anuncio).nivel) }
      : null,
    auditoria: (dados.auditoria ?? []).slice(-LIMITE_AUDITORIA),
    eventos: (dados.eventos ?? []).slice(-500),
    descontos: lerDescontos(dados.descontos),
    mensagensEspera: limparMensagensEspera(dados.mensagensEspera) ?? {},
    atividadeVisual: limparAtividadeVisual(dados.atividadeVisual) ?? { ...ATIVIDADE_PADRAO },
    manutencao: limparManutencao(dados.manutencao),
    modelosDesligados: limparDesligados(dados.modelosDesligados),
    // Registros antigos moravam no caderno; abrir() os migra para o arquivo próprio.
    registros: (dados.registros ?? []).filter((item) => item?.id && tipoDoLog(item.tipo)),
    recados: lerRecados(dados.recados),
    resets: (dados.resets ?? []).filter((item) => item?.hash && item.userId && item.ate > 0).slice(-200),
    notas: lerNotas(dados.notas),
    extras: lerExtras(dados.extras),
  };
}

function lerRecados(bruto: unknown): Record<string, Anuncio> {
  if (!bruto || typeof bruto !== "object") return {};
  const saida: Record<string, Anuncio> = {};
  for (const [id, item] of Object.entries(bruto as Record<string, Anuncio>)) {
    if (!id || !item?.id || !item.texto || !item.ate) continue;
    saida[id] = { id: item.id, texto: item.texto.slice(0, 140), ate: item.ate, nivel: nivelDe(item.nivel) };
  }
  return saida;
}

export class DiarioArquivo extends Diario {
  private fila: Promise<void> = Promise.resolve();
  private esperando = false;
  private perfis: Record<string, Perfil>;
  private contas: Conta[];
  private emailsEmCriacao = new Set<string>();
  private exclusoesPendentes = new Map<string, number>();
  private epocas: Record<string, number>;
  private pessoas: Pessoa[];
  private cotas: Record<string, CotaDia>;
  private checkouts: CheckoutPendente[];
  private pagamentos: Pagamento[];
  private anuncio: Anuncio | null;
  private auditoria: Auditoria[];
  private eventos: string[];
  private descontos: Descontos;
  private mensagensEspera: MensagensEspera;
  private atividadeVisual: AtividadeVisual;
  private manutencao: Manutencao;
  private modelosDesligados: IdModelo[];
  // Registros legados que ainda não chegaram ao arquivo próprio; vazio depois da migração.
  private registrosLegados: Registro[];
  private recados: Record<string, Anuncio>;
  private resets: ResetPedido[];
  // Nota interna da equipe por pessoa: só o painel lê.
  private notas: Record<string, NotaInterna>;
  // Perguntas extras do dia concedidas pela equipe, além da cota do plano.
  private extras: Record<string, ExtraDia>;
  private ultimaGravacao: Promise<void> = Promise.resolve();
  private desfazerPromocao: (() => void) | null = null;
  private desfazerValor: (() => void) | null = null;
  private freioLog = new Map<string, { minuto: number; n: number }>();
  private cachePessoas: { base: Pessoa[]; tamanho: number; mapa: Map<string, Pessoa> } | null = null;
  private cacheContas: { base: Conta[]; tamanho: number; porId: Map<string, Conta>; porEmail: Map<string, Conta> } | null = null;
  private arquivo: string;
  private registros: DiarioRegistros;

  // Sem propriedades de parâmetro: o carregador de TypeScript do node --test só remove tipos.
  private constructor(
    chats: Chat[],
    perfis: Record<string, Perfil>,
    contas: Conta[],
    epocas: Record<string, number>,
    extra: Extra,
    arquivo: string,
    registros: DiarioRegistros,
  ) {
    super(chats);
    this.arquivo = arquivo;
    this.registros = registros;
    this.perfis = perfis;
    this.contas = contas;
    this.epocas = epocas;
    this.pessoas = extra.pessoas;
    this.cotas = extra.cotas;
    this.checkouts = extra.checkouts;
    this.pagamentos = extra.pagamentos;
    this.anuncio = extra.anuncio;
    this.auditoria = extra.auditoria;
    this.eventos = extra.eventos;
    this.descontos = extra.descontos;
    this.mensagensEspera = extra.mensagensEspera;
    this.atividadeVisual = extra.atividadeVisual;
    this.manutencao = extra.manutencao ?? manutencaoVazia();
    this.modelosDesligados = extra.modelosDesligados ?? [];
    this.registrosLegados = extra.registros ?? [];
    this.recados = extra.recados ?? {};
    this.resets = extra.resets ?? [];
    this.notas = extra.notas ?? {};
    this.extras = extra.extras ?? {};
  }

  static async abrir(arquivo: string) {
    let bruto: Buffer;
    try {
      bruto = await readFile(arquivo);
    } catch (erro) {
      const codigo = (erro as NodeJS.ErrnoException).code;
      if (codigo !== "ENOENT") throw erro;
      bruto = Buffer.alloc(0);
    }
    // Caderno em JSON puro, de antes da cifra, ainda é lido; a próxima gravação já sai cifrada.
    const caderno = bruto.length === 0
      ? { chats: [], perfis: {}, contas: [], epocas: {}, ...extraVazio() }
      : lerCaderno(textoClaro(bruto) ? bruto.toString("utf8") : decifrar(bruto));
    const caminhoRegistros = caminhoDosRegistros(arquivo);
    // Um arquivo de registros ilegível não pode derrubar o caderno: segue só com os legados.
    const registros = await DiarioRegistros.abrir(caminhoRegistros, caderno.registros).catch((erro: unknown) => {
      console.warn("[registros] não consegui ler:", (erro as NodeJS.ErrnoException).code ?? "erro");
      return new DiarioRegistros(caminhoRegistros, caderno.registros);
    });
    const diario = new DiarioArquivo(caderno.chats, caderno.perfis, caderno.contas, caderno.epocas, caderno, arquivo, registros);
    if (caderno.registros.length) {
      // Só esquece a cópia do caderno depois que o arquivo de registros confirmou.
      try {
        await registros.gravado();
        diario.registrosLegados = [];
      } catch { /* A cópia antiga continua no caderno até a próxima abertura. */ }
    }
    return diario;
  }

  // Índices por ID, refeitos só quando a lista muda de identidade ou tamanho.
  private mapaPessoas(): Map<string, Pessoa> {
    const cache = this.cachePessoas;
    if (cache && cache.base === this.pessoas && cache.tamanho === this.pessoas.length) return cache.mapa;
    const mapa = new Map<string, Pessoa>();
    // O primeiro vence, como no find() que este índice substitui.
    for (const pessoa of this.pessoas) if (!mapa.has(pessoa.id)) mapa.set(pessoa.id, pessoa);
    this.cachePessoas = { base: this.pessoas, tamanho: this.pessoas.length, mapa };
    return mapa;
  }

  private indiceContas() {
    const cache = this.cacheContas;
    if (cache && cache.base === this.contas && cache.tamanho === this.contas.length) return cache;
    const novo = { base: this.contas, tamanho: this.contas.length, porId: new Map<string, Conta>(), porEmail: new Map<string, Conta>() };
    for (const conta of this.contas) {
      if (!novo.porId.has(conta.id)) novo.porId.set(conta.id, conta);
      if (!novo.porEmail.has(conta.email)) novo.porEmail.set(conta.email, conta);
    }
    this.cacheContas = novo;
    return novo;
  }

  epocaSessao(userId: string): number {
    return this.epocas[userId] ?? 0;
  }

  sessaoValida(userId: string, epoca: number): boolean {
    return Number.isSafeInteger(epoca) && epoca === this.epocaSessao(userId);
  }

  // Enquanto a exclusão não chega ao disco, exclusoesPendentes barra login e reset da pessoa.
  // O estado sem ela é gravado antes de mexer na memória: se o disco falhar, nada muda.
  async excluirUsuario(userId: string): Promise<void> {
    this.exclusoesPendentes.set(userId, (this.exclusoesPendentes.get(userId) ?? 0) + 1);
    const manterAuditoria = (item: Auditoria) =>
      item.adminId !== userId && item.alvo !== userId && !item.alvo.startsWith(`${userId}:`);
    const gravacao = this.fila.then(async () => {
      const perfis = { ...this.perfis };
      const cotas = { ...this.cotas };
      // A época não é apagada, sobe um: um token antigo da conta excluída deixa de valer.
      const epocas = { ...this.epocas, [userId]: this.epocaSessao(userId) + 1 };
      delete perfis[userId];
      delete cotas[userId];
      const recados = { ...this.recados };
      delete recados[userId];
      const notas = { ...this.notas };
      delete notas[userId];
      const extras = { ...this.extras };
      delete extras[userId];
      await this.gravarEstado({
        chats: this.chats.filter((chat) => chat.userId !== userId),
        perfis,
        contas: this.contas.filter((conta) => conta.id !== userId),
        epocas,
        pessoas: this.pessoas.filter((pessoa) => pessoa.id !== userId),
        cotas,
        checkouts: this.checkouts.filter((item) => item.userId !== userId),
        pagamentos: this.pagamentos.filter((item) => item.userId !== userId),
        recados,
        notas,
        extras,
        auditoria: this.auditoria.filter(manterAuditoria),
      });
      this.chats = this.chats.filter((chat) => chat.userId !== userId);
      delete this.perfis[userId];
      this.contas = this.contas.filter((conta) => conta.id !== userId);
      this.epocas[userId] = epocas[userId]!;
      this.pessoas = this.pessoas.filter((pessoa) => pessoa.id !== userId);
      delete this.cotas[userId];
      this.checkouts = this.checkouts.filter((item) => item.userId !== userId);
      this.pagamentos = this.pagamentos.filter((item) => item.userId !== userId);
      delete this.recados[userId];
      delete this.notas[userId];
      delete this.extras[userId];
      this.auditoria = this.auditoria.filter(manterAuditoria);
      this.registrosLegados = this.registrosLegados.filter((item) => item.userId !== userId);
      // Os registros da pessoa saem também do arquivo de registros (reescrito sem eles).
      await this.registros.remover((item) => item.userId !== userId).catch(() => {});
    });
    this.ultimaGravacao = gravacao;
    this.fila = gravacao.catch(() => {});
    try {
      await gravacao;
    } finally {
      const restantes = (this.exclusoesPendentes.get(userId) ?? 1) - 1;
      if (restantes > 0) this.exclusoesPendentes.set(userId, restantes);
      else this.exclusoesPendentes.delete(userId);
    }
  }

  lerPerfil(userId: string): Perfil {
    return this.perfis[userId] ?? normalizarPerfil(undefined);
  }

  idsComRotinaEmail(): string[] {
    return this.pessoas.filter((pessoa) => this.perfis[pessoa.id]?.rotinaEmail).map((pessoa) => pessoa.id);
  }

  gravarPerfil(userId: string, perfil: Perfil) {
    this.perfis[userId] = normalizarPerfil(perfil);
    void this.persistir().catch(() => {});
  }

  async gravarPerfilConfirmado(userId: string, perfil: Perfil): Promise<void> {
    const anterior = this.perfis[userId];
    this.gravarPerfil(userId, perfil);
    try {
      await this.garantirGravado();
    } catch (erro) {
      if (anterior) this.perfis[userId] = anterior;
      else delete this.perfis[userId];
      try { await this.garantirGravado(); } catch { /* O arquivo anterior continua sendo a referência. */ }
      throw erro;
    }
  }

  async criarContaConfirmada(nome: string, emailBruto: string, senha: string): Promise<ResultadoCadastro> {
    if (manutencaoAtiva(this.manutencao)) return { ok: false, motivo: "manutencao" };
    const email = emailLimpo(emailBruto);
    const nomeLimpo = nome.replace(/\s+/g, " ").trim().slice(0, 40);
    if (!email || nomeLimpo.length < 1 || senha.length < 8 || senha.length > 72) return { ok: false, motivo: "invalido" };
    if (emailReservadoParaAdmin(email)) return { ok: false, motivo: "existe" };
    if (this.emailsEmCriacao.has(email) || this.contas.some((conta) => conta.email === email)) return { ok: false, motivo: "existe" };
    // Reserva o e-mail enquanto o hash da senha é calculado: dois cadastros iguais ao mesmo tempo não passam.
    this.emailsEmCriacao.add(email);
    const id = crypto.randomUUID();
    try {
      const conta: Conta = { id, email, nome: nomeLimpo, senha: await gerarSenha(senha) };
      const pessoa = pessoaLivre({ id, email, nome: nomeLimpo, origem: "conta" });
      let resultado: ResultadoCadastro = { ok: false, motivo: "existe" };
      const gravacao = this.fila.then(async () => {
        if (manutencaoAtiva(this.manutencao)) {
          resultado = { ok: false, motivo: "manutencao" };
          return;
        }
        if (this.contas.some((item) => item.email === email)) return;
        const contas = [...this.contas, conta];
        const pessoas = [...this.pessoas, pessoa];
        try {
          await this.gravarEstado({ contas, pessoas });
        } catch {
          // Mais uma tentativa antes de desistir do cadastro.
          await this.gravarEstado({ contas, pessoas });
        }
        this.contas = contas;
        this.pessoas = pessoas;
        resultado = { ok: true, id, nome: nomeLimpo };
        this.registrarLog("cadastro", "conta com e-mail e senha", id);
      });
      this.ultimaGravacao = gravacao;
      this.fila = gravacao.catch(() => {});
      await gravacao;
      return resultado;
    } finally {
      this.emailsEmCriacao.delete(email);
    }
  }

  async autenticar(emailBruto: string, senha: string): Promise<{ id: string; nome: string; email: string } | null> {
    const email = emailLimpo(emailBruto);
    if (!email) return null;
    const conta = this.indiceContas().porEmail.get(email);
    if (!conta) {
      await gastarSenha(senha);
      // Sem e-mail no registro: só a contagem serve para notar tentativa em massa.
      this.registrarLog("login-recusado", "e-mail sem conta");
      return null;
    }
    if (!await confereSenha(senha, conta.senha)) {
      this.registrarLog("login-recusado", "senha incorreta", conta.id);
      return null;
    }
    // A conta pode ter sido apagada enquanto a senha era conferida.
    if (!this.contas.includes(conta) || this.exclusoesPendentes.has(conta.id)) return null;
    return { id: conta.id, nome: conta.nome, email: conta.email };
  }

  pedirReset(emailBruto: string, agora = Date.now()): string | null {
    const email = emailLimpo(emailBruto);
    if (!email) return null;
    const conta = this.indiceContas().porEmail.get(email);
    if (!conta) return null;
    const token = novoTokenReset();
    const hash = hashDoToken(token);
    // Um pedido novo substitui o anterior ainda não usado da mesma conta.
    this.resets = [
      ...this.resets.filter((item) => item.userId !== conta.id || item.usado),
      { hash, userId: conta.id, ate: agora + PRAZO_RESET_MS, usado: false },
    ].slice(-200);
    this.registrarLog("reset", "pedido", conta.id);
    void this.persistir().catch(() => {});
    return token;
  }

  async consumirReset(token: string, senha: string, agora = Date.now()): Promise<boolean> {
    const inicio = Date.now();
    if (!tokenResetValido(token) || senha.length < 8 || senha.length > 72) {
      await gastarSenha(senha);
      return false;
    }
    const hash = hashDoToken(token);
    const pedido = this.resets.find((item) => item.hash === hash && !item.usado && item.ate > agora);
    if (!pedido) {
      await gastarSenha(senha);
      return false;
    }
    const hashNova = await gerarSenha(senha);
    return operacaoDoUsuario(pedido.userId, async () => {
      // O hash é assíncrono. Revalidar dentro da fila de escrita impede uso duplo,
      // consumo de pedido substituído e publicação da senha antes de o disco confirmar.
      let consumiu = false;
      const gravacao = this.fila.then(async () => {
        const instante = agora + (Date.now() - inicio);
        if (!this.resets.includes(pedido) || pedido.usado || pedido.ate <= instante ||
            !this.contaExiste(pedido.userId) || this.exclusoesPendentes.has(pedido.userId)) return;
        const contas = this.contas.map((conta) => (conta.id === pedido.userId ? { ...conta, senha: hashNova } : conta));
        const resets = this.resets.map((item) => (item.hash === hash ? { ...item, usado: true } : item));
        const epoca = this.epocaSessao(pedido.userId) + 1;
        await this.gravarEstado({ contas, resets, epocas: { ...this.epocas, [pedido.userId]: epoca } });
        this.contas = contas;
        // Um novo pedido de reset pode ter chegado durante a escrita.
        this.resets = this.resets.map((item) => (item.hash === hash ? { ...item, usado: true } : item));
        this.epocas[pedido.userId] = epoca;
        consumiu = true;
        this.registrarLog("reset", "senha trocada; sessões encerradas", pedido.userId);
    });
    this.ultimaGravacao = gravacao;
    this.fila = gravacao.catch(() => {});
    await gravacao;
    return consumiu;
    });
  }

  contaExiste(userId: string): boolean {
    return this.indiceContas().porId.has(userId);
  }

  // Deixa a conta de admin com a senha do .env (ADMIN_SENHA). Cria a conta se faltar, porque o
  // cadastro do site recusa e-mail de admin. Só grava quando algo muda; trocar a senha encerra as sessões.
  async garantirContaAdmin(emailBruto: string, senha: string, idPreferido?: string): Promise<"igual" | "senha" | "criada"> {
    const email = emailLimpo(emailBruto);
    if (!email) throw new Error("E-mail de admin inválido.");
    if (senha.length < 8 || senha.length > 72) throw new Error("ADMIN_SENHA precisa ter de 8 a 72 caracteres.");
    const existente = this.indiceContas().porEmail.get(email);
    if (existente && await confereSenha(senha, existente.senha)) return "igual";
    const hashNova = await gerarSenha(senha);
    let resultado: "igual" | "senha" | "criada" = "igual";
    const gravacao = this.fila.then(async () => {
      const atual = this.contas.find((conta) => conta.email === email);
      if (atual) {
        const contas = this.contas.map((conta) => (conta === atual ? { ...conta, senha: hashNova } : conta));
        const epoca = this.epocaSessao(atual.id) + 1;
        await this.gravarEstado({ contas, epocas: { ...this.epocas, [atual.id]: epoca } });
        this.contas = contas;
        this.epocas[atual.id] = epoca;
        resultado = "senha";
        this.registrarLog("reset", "senha do admin definida pelo .env", atual.id);
        return;
      }
      // O ID de ADMIN_USER_IDS só serve se ninguém o usa; senão a conta nasce com um novo.
      const livre = idPreferido && !this.contaExiste(idPreferido) && !this.pessoaExistente(idPreferido);
      const id = livre ? idPreferido : crypto.randomUUID();
      const conta: Conta = { id, email, nome: "Admin", senha: hashNova };
      const contas = [...this.contas, conta];
      const pessoas = [...this.pessoas, pessoaLivre({ id, email, nome: "Admin", origem: "conta" })];
      await this.gravarEstado({ contas, pessoas });
      this.contas = contas;
      this.pessoas = pessoas;
      resultado = "criada";
      this.registrarLog("cadastro", "conta de admin criada pelo .env", id);
    });
    this.ultimaGravacao = gravacao;
    this.fila = gravacao.catch(() => {});
    await gravacao;
    return resultado;
  }

  override criar(userId: string): Chat {
    const chat = super.criar(userId);
    void this.persistir().catch(() => {});
    return chat;
  }

  async criarConfirmado(userId: string): Promise<Chat> {
    const chat = this.criar(userId);
    try {
      await this.garantirGravado();
      return chat;
    } catch (erro) {
      this.chats = this.chats.filter((item) => item.id !== chat.id);
      try { await this.garantirGravado(); } catch { /* O arquivo anterior ainda é a referência. */ }
      throw erro;
    }
  }

  override gravar(userId: string, chat: Chat): boolean {
    const ok = super.gravar(userId, chat);
    if (ok) void this.persistir().catch(() => {});
    return ok;
  }

  override apagar(userId: string, chatId: string): boolean {
    const ok = super.apagar(userId, chatId);
    if (ok) void this.persistir().catch(() => {});
    return ok;
  }

  async apagarConfirmado(userId: string, chatId: string): Promise<boolean> {
    const indice = this.chats.findIndex((chat) => chat.id === chatId && chat.userId === userId);
    if (indice < 0) return false;
    const [removido] = this.chats.splice(indice, 1);
    try {
      await this.garantirGravado();
      return true;
    } catch (erro) {
      if (!this.chats.some((chat) => chat.id === chatId && chat.userId === userId)) {
        this.chats.splice(Math.min(indice, this.chats.length), 0, removido);
      }
      try { await this.garantirGravado(); } catch { /* O arquivo anterior ainda é a fonte persistida. */ }
      throw erro;
    }
  }

  async confirmarEdicao(userId: string, chat: Chat, reverter: (atual: Chat) => void): Promise<boolean> {
    if (!this.gravar(userId, chat)) return false;
    try {
      await this.garantirGravado();
      return true;
    } catch (erro) {
      const atual = this.ler(userId, chat.id);
      if (atual) {
        reverter(atual);
        this.gravar(userId, atual);
        try { await this.garantirGravado(); } catch { /* O erro original segue para a rota. */ }
      }
      throw erro;
    }
  }

  garantirPessoa(parcial: { id: string; email?: string; nome?: string; origem?: "conta" | "google" }) {
    const existente = this.mapaPessoas().get(parcial.id);
    if (existente) {
      if (parcial.email) existente.email = parcial.email.slice(0, 80);
      if (parcial.nome) existente.nome = parcial.nome.replace(/\s+/g, " ").trim().slice(0, 40) || existente.nome;
      void this.persistir().catch(() => {});
      return existente;
    }
    const pessoa = pessoaLivre({
      ...parcial,
      origem: parcial.origem ?? (this.contaExiste(parcial.id) ? "conta" : "google"),
    });
    this.pessoas.push(pessoa);
    void this.persistir().catch(() => {});
    return pessoa;
  }

  async garantirPessoaConfirmada(parcial: { id: string; email?: string; nome?: string; origem?: "conta" | "google" }) {
    const anterior = this.pessoaExistente(parcial.id);
    const copia = anterior ? { ...anterior } : null;
    const pessoa = this.garantirPessoa(parcial);
    try {
      await this.garantirGravado();
      // Só a entrada (Auth.js) chama este método. Conta com senha nasce em criarContaConfirmada;
      // a primeira entrada com Google é o cadastro dela (o painel conta cadastros por registro).
      if (!copia) this.registrarLog("cadastro", pessoa.origem === "google" ? "conta Google" : "primeira entrada", pessoa.id);
      this.registrarLog("login", pessoa.origem === "google" ? "entrou com Google" : "entrou com e-mail e senha", pessoa.id);
      return pessoa;
    } catch (erro) {
      if (copia) Object.assign(pessoa, copia);
      else this.pessoas = this.pessoas.filter((item) => item.id !== parcial.id);
      try { await this.garantirGravado(); } catch { /* O arquivo anterior continua sendo a referência. */ }
      throw erro;
    }
  }

  pessoaExistente(userId: string): Pessoa | null {
    return this.mapaPessoas().get(userId) ?? null;
  }

  pessoaDe(userId: string): Pessoa {
    return this.mapaPessoas().get(userId) ?? this.garantirPessoa({ id: userId });
  }

  planoDe(userId: string, agora = Date.now()) {
    const pessoa = this.pessoaExistente(userId);
    return planoVigente(pessoa?.plano ?? "livre", pessoa?.planoAte ?? null, agora);
  }

  listarPessoas(agora = Date.now()) {
    const dia = diaEmSaoPaulo(agora);
    let mudou = false;
    // A passada também expira bloqueios vencidos e completa e-mail e nome a partir da conta.
    const contas = this.indiceContas().porId;
    const lista = this.pessoas.map((pessoa) => {
      this.bloqueioDe(pessoa.id, agora);
      const conta = contas.get(pessoa.id);
      if (conta?.email && !pessoa.email) {
        pessoa.email = conta.email;
        mudou = true;
      }
      if (conta?.nome && pessoa.nome === "Você") {
        pessoa.nome = conta.nome;
        mudou = true;
      }
      const plano = this.planoDe(pessoa.id, agora);
      const cota = this.cotas[pessoa.id];
      return {
        ...pessoa,
        planoAtual: plano.id,
        usadasHoje: cota?.dia === dia ? cota.usadas : 0,
        tetoHoje: plano.perguntasDia + this.extrasHoje(pessoa.id, agora),
      };
    });
    if (mudou) void this.persistir().catch(() => {});
    return lista;
  }

  // Resumo do painel: números agregados, sem a lista de pessoas.
  visao() {
    const pessoas = this.listarPessoas();
    const porPlano = { livre: 0, estudo: 0, foco: 0, tutor: 0 };
    const usoHoje = {
      livre: { perguntas: 0, pessoas: 0 },
      estudo: { perguntas: 0, pessoas: 0 },
      foco: { perguntas: 0, pessoas: 0 },
      tutor: { perguntas: 0, pessoas: 0 },
    };
    let bloqueadas = 0;
    for (const pessoa of pessoas) {
      porPlano[pessoa.planoAtual] += 1;
      usoHoje[pessoa.planoAtual].perguntas += pessoa.usadasHoje;
      if (pessoa.usadasHoje > 0) usoHoje[pessoa.planoAtual].pessoas += 1;
      if (pessoa.bloqueada) bloqueadas += 1;
    }
    const dia = diaEmSaoPaulo();
    const perguntasHoje = Object.values(this.cotas).reduce((soma, cota) => soma + (cota.dia === dia ? cota.usadas : 0), 0);
    return {
      pessoas: pessoas.length,
      porPlano,
      perguntasHoje,
      bloqueadas,
      receitaCentavos: this.pagamentos.reduce((soma, pagamento) => soma + pagamento.valorCentavos, 0),
      pagos: pessoas.length - porPlano.livre,
      usoHoje,
    };
  }

  // Nome legível de cada ID pedido; IDs desconhecidos ficam de fora.
  nomesDe(ids: Iterable<string>): Record<string, string> {
    const pessoas = this.mapaPessoas();
    const saida: Record<string, string> = {};
    for (const id of ids) {
      const pessoa = pessoas.get(id);
      if (pessoa && !(id in saida)) saida[id] = pessoa.nome && pessoa.nome !== "Você" ? pessoa.nome : pessoa.email || pessoa.nome;
    }
    return saida;
  }

  descontoDe(plano: IdPlano, agora = Date.now()): number {
    if (plano === "livre") return 0;
    const desconto = this.descontos[plano];
    if (!desconto) return 0;
    if (desconto.ate && Date.parse(desconto.ate) <= agora) return 0;
    return desconto.percentual;
  }

  precoCobrado(plano: IdPlano, agora = Date.now()): number {
    const bruto = planoPorId(plano).precoCentavos;
    return precoComDesconto(bruto, this.descontoDe(plano, agora));
  }

  precos() {
    return (["estudo", "foco", "tutor"] as const).map((id) => {
      const plano = planoPorId(id);
      const desconto = this.descontos[id];
      const vigente = this.descontoDe(id);
      return {
        id,
        nome: plano.nome,
        precoCentavos: plano.precoCentavos,
        percentual: vigente,
        ate: vigente && desconto?.ate ? desconto.ate : null,
        precoFinal: this.precoCobrado(id),
      };
    });
  }

  definirDesconto(plano: "estudo" | "foco" | "tutor", percentual: number, horas: number | null, adminId: string): string | null {
    const corte = Math.round(percentual);
    if (!Number.isInteger(corte) || corte < 0 || corte > 90) return "O desconto fica entre 0 e 90%.";
    if (corte === 0) delete this.descontos[plano];
    else {
      if (precoComDesconto(planoPorId(plano).precoCentavos, corte) < 200) return "Esse desconto deixa o plano abaixo de R$ 2.";
      this.descontos[plano] = {
        percentual: corte,
        ate: horas && horas > 0 ? new Date(Date.now() + horas * 3_600_000).toISOString() : null,
      };
    }
    this.anotar(adminId, "desconto", `${plano}:${corte}`);
    void this.persistir().catch(() => {});
    return null;
  }

  zerarCota(userId: string, adminId: string) {
    const dia = diaEmSaoPaulo();
    this.cotas[userId] = { dia, usadas: 0 };
    this.anotar(adminId, "cota", userId);
    void this.persistir().catch(() => {});
  }

  estender(userId: string, dias: number, adminId: string, agora = Date.now()): string | null {
    const pessoa = this.pessoaExistente(userId);
    if (!pessoa) return "Pessoa não encontrada.";
    if (this.planoDe(userId, agora).id === "livre") return "O plano Livre não tem data para estender.";
    // Plano ainda vigente: soma a partir do fim dele, não de hoje.
    const base = pessoa.planoAte && Date.parse(pessoa.planoAte) > agora ? Date.parse(pessoa.planoAte) : agora;
    const fim = new Date(base);
    fim.setUTCDate(fim.getUTCDate() + dias);
    pessoa.planoAte = fim.toISOString();
    this.anotar(adminId, "estender", `${userId}:${dias}`, agora);
    void this.persistir().catch(() => {});
    return null;
  }

  definirPlano(userId: string, plano: IdPlano, ate: string | null, adminId: string) {
    const pessoa = this.pessoaDe(userId);
    pessoa.plano = planoPorId(plano).id;
    pessoa.planoAte = pessoa.plano === "livre" ? null : ate;
    this.anotar(adminId, "plano", `${userId}:${pessoa.plano}`);
    void this.persistir().catch(() => {});
  }

  // Fotografa a pessoa antes de uma ação do painel; a função devolvida restaura se a gravação falhar.
  prepararReversao(userId: string): () => void {
    const pessoa = this.pessoaExistente(userId);
    const pessoaAntes = pessoa ? { ...pessoa } : null;
    const cota = this.cotas[userId];
    const cotaAntes = cota ? { ...cota } : null;
    const extra = this.extras[userId];
    const extraAntes = extra ? { ...extra } : null;
    const notaAntes = this.notas[userId] ?? null;
    const auditoria = this.auditoria;
    return () => {
      const atual = this.pessoas.find((item) => item.id === userId);
      if (atual && pessoaAntes) Object.assign(atual, pessoaAntes);
      if (cotaAntes) this.cotas[userId] = cotaAntes;
      else delete this.cotas[userId];
      if (extraAntes) this.extras[userId] = extraAntes;
      else delete this.extras[userId];
      if (notaAntes) this.notas[userId] = notaAntes;
      else delete this.notas[userId];
      this.auditoria = auditoria;
    };
  }

  // Perguntas extras que a equipe deu para hoje (dia de São Paulo).
  extrasHoje(userId: string, agora = Date.now()): number {
    const extra = this.extras[userId];
    return extra && extra.dia === diaEmSaoPaulo(agora) ? extra.n : 0;
  }

  // Teto de perguntas do dia: cota do plano mais as extras de hoje.
  tetoDoDia(userId: string, agora = Date.now()): number {
    return this.planoDe(userId, agora).perguntasDia + this.extrasHoje(userId, agora);
  }

  concederExtras(userId: string, quantidade: number, adminId: string, agora = Date.now()): string | null {
    if (!this.pessoaExistente(userId)) return "Pessoa não encontrada.";
    if (!Number.isInteger(quantidade) || quantidade < 1) return "Informe quantas perguntas extras.";
    const total = this.extrasHoje(userId, agora) + quantidade;
    if (total > LIMITE_EXTRAS_DIA) return `O limite é de ${LIMITE_EXTRAS_DIA} perguntas extras por dia.`;
    this.extras[userId] = { dia: diaEmSaoPaulo(agora), n: total };
    this.anotar(adminId, "extras", `${userId}:${quantidade}`, agora);
    void this.persistir().catch(() => {});
    return null;
  }

  notaDe(userId: string): NotaInterna | null {
    return this.notas[userId] ?? null;
  }

  // Texto vazio apaga a nota. O texto não entra na auditoria, só o fato de ter mudado.
  definirNota(userId: string, texto: string, adminId: string, agora = Date.now()): NotaInterna | null {
    if (!this.pessoaExistente(userId)) return null;
    if (texto) this.notas[userId] = { texto, em: new Date(agora).toISOString(), adminId };
    else delete this.notas[userId];
    this.anotar(adminId, "nota", `${userId}:${texto ? "editada" : "apagada"}`, agora);
    void this.persistir().catch(() => {});
    return this.notas[userId] ?? null;
  }

  // Só contas com senha têm o que redefinir; quem entra com Google não tem.
  temSenha(userId: string): boolean {
    return this.contaExiste(userId);
  }

  // Pedido de redefinição feito pela equipe: o mesmo token do fluxo público, mandado
  // para o e-mail da própria conta. Devolve o e-mail e o token só para o envio.
  pedirResetPeloAdmin(userId: string, adminId: string, agora = Date.now()): { email: string; token: string } | null {
    const conta = this.indiceContas().porId.get(userId);
    if (!conta || this.exclusoesPendentes.has(userId)) return null;
    const token = this.pedirReset(conta.email, agora);
    if (!token) return null;
    this.anotar(adminId, "reset-senha", userId, agora);
    return { email: conta.email, token };
  }

  // Desfaz um pedido de redefinição que não chegou ao disco.
  prepararReversaoReset(): () => void {
    const resets = this.resets;
    const auditoria = this.auditoria;
    const marca = this.registros.ultimo();
    return () => {
      this.resets = resets;
      this.auditoria = auditoria;
      this.registros.descartarDepois(marca);
    };
  }

  // Números do painel para os últimos `dias` dias de São Paulo e o período anterior.
  metricas(dias: Periodo, agora = Date.now()): Metricas {
    const DIA = 86_400_000;
    // Basta ler os registros a partir do começo do período anterior (com um dia de folga).
    const registros = this.registros.desde(agora - (2 * dias + 1) * DIA);
    const maisAntigo = this.registros.maisAntigo();
    const cheio = this.registros.total >= this.registros.limiteItens;
    // Os registros estão completos desde o prazo de retenção, ou desde o mais antigo
    // quando o teto de eventos já cortou o começo.
    const prazo = agora - PRAZO_REGISTROS_MS;
    const historicoDesde = cheio && maisAntigo ? Math.max(prazo, Date.parse(maisAntigo.em)) : prazo;
    return calcularMetricas({
      registros,
      pagamentos: this.pagamentos,
      pessoas: this.listarPessoas(agora),
      historicoDesde,
    }, dias, agora);
  }

  todosPagamentos(): Pagamento[] {
    return this.pagamentos.slice();
  }

  // Exportar dados pessoais fica na auditoria: quem, o quê e quantas linhas.
  registrarExportacao(adminId: string, recurso: string, linhas: number, agora = Date.now()) {
    this.anotar(adminId, "exportar", `csv:${recurso}:${linhas}`, agora);
    void this.persistir().catch(() => {});
  }

  prepararReversaoPainel(): () => void {
    const descontos = Object.fromEntries(
      Object.entries(this.descontos).flatMap(([id, desconto]) => (desconto ? [[id, { ...desconto }]] : [])),
    ) as Descontos;
    const anuncio = this.anuncio ? { ...this.anuncio } : null;
    const mensagens = { ...this.mensagensEspera };
    const atividade = { ...this.atividadeVisual };
    const manutencao = { ...this.manutencao };
    const modelosDesligados = this.modelosDesligados;
    const marcaRegistros = this.registros.ultimo();
    const recados = { ...this.recados };
    const epocas = { ...this.epocas };
    const auditoria = this.auditoria;
    return () => {
      this.descontos = descontos;
      this.anuncio = anuncio;
      this.mensagensEspera = mensagens;
      this.atividadeVisual = atividade;
      this.manutencao = manutencao;
      this.modelosDesligados = modelosDesligados;
      this.registros.descartarDepois(marcaRegistros);
      this.recados = recados;
      this.epocas = epocas;
      this.auditoria = auditoria;
    };
  }

  bloquear(
    userId: string,
    bloqueada: boolean,
    adminId: string,
    extra?: { motivo?: string; ate?: string | null; horas?: number | null; agora?: number },
  ) {
    const pessoa = this.pessoaDe(userId);
    if (!bloqueada) {
      pessoa.bloqueada = false;
      pessoa.motivoBloqueio = null;
      pessoa.bloqueadaAte = null;
    } else {
      pessoa.bloqueada = true;
      pessoa.motivoBloqueio = motivoLimpo(extra?.motivo);
      const horas = extra?.horas;
      pessoa.bloqueadaAte =
        typeof extra?.ate === "string"
          ? extra.ate
          : horas && horas > 0
            ? new Date((extra?.agora ?? Date.now()) + horas * 3_600_000).toISOString()
            : null;
    }
    this.anotar(adminId, bloqueada ? "bloquear" : "desbloquear", userId);
    void this.persistir().catch(() => {});
  }

  bloqueioDe(userId: string, agora = Date.now()): { motivo: string | null; ate: string | null } | null {
    const pessoa = this.mapaPessoas().get(userId);
    if (!pessoa?.bloqueada) return null;
    const fim = instanteDaPausa(pessoa.bloqueadaAte);
    // Bloqueio com prazo vencido é desfeito na primeira consulta depois do fim.
    if (fim !== null && fim <= agora) {
      pessoa.bloqueada = false;
      pessoa.motivoBloqueio = null;
      pessoa.bloqueadaAte = null;
      void this.persistir().catch(() => {});
      return null;
    }
    return { motivo: pessoa.motivoBloqueio, ate: pessoa.bloqueadaAte };
  }

  private cotaDoDia(userId: string, agora: number): CotaDia {
    const dia = diaEmSaoPaulo(agora);
    const cota = this.cotas[userId];
    if (!cota || cota.dia !== dia) return { dia, usadas: 0, desafios: 0 };
    return { dia, usadas: cota.usadas, desafios: cota.desafios ?? 0 };
  }

  // A pergunta é contada antes do turno; devolverPergunta desfaz se ele não acontecer.
  reservarPergunta(userId: string, agora = Date.now()): boolean {
    const teto = this.tetoDoDia(userId, agora);
    const cota = this.cotaDoDia(userId, agora);
    if (cota.usadas >= teto) {
      this.registrarLog("cota", `perguntas de hoje esgotadas (${teto})`, userId);
      return false;
    }
    this.cotas[userId] = { ...cota, usadas: cota.usadas + 1 };
    this.registrarLog("turno", `pergunta ${cota.usadas + 1} de ${teto}`, userId);
    void this.persistir().catch(() => {});
    return true;
  }

  devolverPergunta(userId: string, agora = Date.now()) {
    const cota = this.cotas[userId];
    if (!cota || cota.dia !== diaEmSaoPaulo(agora)) return;
    cota.usadas = Math.max(0, cota.usadas - 1);
    // A rota devolve a pergunta quando o turno falha, é cancelado ou o desafio é recusado.
    this.registrarLog("turno", "pergunta devolvida (falha, cancelamento ou recusa)", userId);
    void this.persistir().catch(() => {});
  }

  reservarDesafio(userId: string, agora = Date.now()): boolean {
    const plano = this.planoDe(userId, agora);
    const cota = this.cotaDoDia(userId, agora);
    const teto = tetoDesafioDoDia(plano.id);
    if ((cota.desafios ?? 0) >= teto) {
      this.registrarLog("cota", "desafio de hoje já usado", userId);
      return false;
    }
    this.cotas[userId] = { ...cota, desafios: (cota.desafios ?? 0) + 1 };
    this.registrarLog("turno", "desafio gerado", userId);
    void this.persistir().catch(() => {});
    return true;
  }

  devolverDesafio(userId: string, agora = Date.now()) {
    const cota = this.cotas[userId];
    if (!cota || cota.dia !== diaEmSaoPaulo(agora)) return;
    cota.desafios = Math.max(0, (cota.desafios ?? 0) - 1);
    void this.persistir().catch(() => {});
  }

  restantes(userId: string, agora = Date.now()) {
    const cota = this.cotas[userId];
    const usadas = cota?.dia === diaEmSaoPaulo(agora) ? cota.usadas : 0;
    return Math.max(0, this.tetoDoDia(userId, agora) - usadas);
  }

  guardarCheckout(checkout: CheckoutPendente) {
    const novo = !this.checkouts.some((item) => item.id === checkout.id);
    this.checkouts = reterCheckouts([checkout, ...this.checkouts.filter((item) => item.id !== checkout.id && item.chave !== checkout.chave)]);
    if (novo) this.registrarLog("checkout", `criado: ${checkout.plano} ${checkout.valorCentavos} centavos`, checkout.userId);
    void this.persistir().catch(() => {});
  }

  async guardarCheckoutConfirmado(checkout: CheckoutPendente): Promise<void> {
    if (this.checkoutJaPago(checkout.id, checkout.chave)) throw new Error("Esse checkout já foi pago.");
    const anteriores = this.checkouts;
    this.guardarCheckout(checkout);
    try {
      await this.garantirGravado();
    } catch (erro) {
      this.checkouts = anteriores;
      try { await this.garantirGravado(); } catch { /* O arquivo anterior ainda é a referência. */ }
      throw erro;
    }
  }

  checkoutDe(id: string) {
    return this.checkouts.find((item) => item.id === id) ?? null;
  }

  async marcarCheckoutEncerradoConfirmado(
    id: string,
    userId: string,
    status: "expired" | "failed",
  ): Promise<"marcado" | "repetido" | "ausente"> {
    const checkout = this.checkouts.find((item) => item.id === id && item.userId === userId);
    if (!checkout) return "ausente";
    if (checkout.situacao === status) return "repetido";
    const anteriores = this.checkouts;
    const encerrado = { ...checkout, situacao: status, encerradoEm: new Date().toISOString() };
    this.checkouts = reterCheckouts([encerrado, ...this.checkouts.filter((item) => item !== checkout)]);
    try {
      await this.garantirGravado();
    } catch (erro) {
      this.checkouts = anteriores;
      try { await this.garantirGravado(); } catch { /* O arquivo anterior ainda é a referência. */ }
      throw erro;
    }
    this.registrarLog("checkout", `${status === "expired" ? "expirou" : "falhou"}: ${checkout.plano}`, userId);
    return "marcado";
  }

  // Além de checkoutId e chave, o próprio id do evento pode trazer o checkout (`checkout.paid:<id>`).
  checkoutJaPago(id: string, chave: string): boolean {
    return this.pagamentos.some((item) =>
      item.checkoutId === id || item.checkoutChave === chave ||
      item.id === `checkout.paid:${id}` || item.id === `payment.paid:${id}`,
    );
  }

  checkoutPagoDoUsuario(id: string, userId: string): boolean {
    return this.pagamentos.some((item) => item.userId === userId && (
      item.checkoutId === id || item.id === `checkout.paid:${id}` || item.id === `consulta.checkout.paid:${id}`
    ));
  }

  checkoutsDoUsuario(userId: string): CheckoutPendente[] {
    return this.checkouts.filter((item) => item.userId === userId).map((item) => ({ ...item }));
  }

  jaPediu(userId: string, plano: IdPlano) {
    return this.checkouts.some((item) => item.userId === userId && item.plano === plano) ||
      this.pagamentos.some((item) => item.userId === userId && item.plano === plano);
  }

  // Checkout pendente do mesmo plano criado há menos de 25 minutos.
  checkoutAberto(userId: string, plano: IdPlano, agora = Date.now()) {
    return (
      this.checkouts.find(
        (item) => item.userId === userId && item.plano === plano && !item.situacao && agora - Date.parse(item.criadoEm) < 25 * 60_000,
      ) ?? null
    );
  }

  // Aplica um pagamento confirmado (webhook ou conciliação). eventoId já visto não roda de novo.
  // Deixa pronto um desfazer; quem chamou confirma ou reverte depois de gravar.
  promover(pistas: string[], eventoId: string, valorCentavos: number, agora = Date.now()): "promovido" | "repetido" | "ausente" | "valor" {
    if (!eventoId || this.eventos.includes(eventoId)) return "repetido";
    const pistasLimpas = pistas.filter(Boolean);
    if (this.pagamentos.some((item) =>
      (item.checkoutId && pistasLimpas.includes(item.checkoutId)) ||
      (item.checkoutChave && pistasLimpas.includes(item.checkoutChave)),
    )) return "repetido";
    const checkout = this.checkouts.find((item) => pistasLimpas.includes(item.id) || pistasLimpas.includes(item.chave));
    if (!checkout) return "ausente";
    if (checkout.valorCentavos !== valorCentavos) {
      // Valor diferente do cobrado: o evento fica marcado como visto, mas o plano não muda.
      const eventosAntes = this.eventos;
      this.eventos = [...this.eventos, eventoId].slice(-500);
      this.desfazerValor = () => {
        this.eventos = eventosAntes;
      };
      void this.persistir().catch(() => {});
      return "valor";
    }
    const pessoa = this.pessoaDe(checkout.userId);
    const planoAntes = pessoa.plano;
    const ateAntes = pessoa.planoAte;
    const checkoutsAntes = this.checkouts;
    const pagamentosAntes = this.pagamentos;
    const eventosAntes = this.eventos;
    // Renovação do mesmo plano ainda vigente soma o mês ao fim atual.
    const base =
      pessoa.plano === checkout.plano && pessoa.planoAte && Date.parse(pessoa.planoAte) > agora
        ? Date.parse(pessoa.planoAte)
        : agora;
    this.eventos = [...this.eventos, eventoId].slice(-500);
    pessoa.plano = checkout.plano;
    pessoa.planoAte = acrescentarMes(base);
    this.pagamentos = [
      { id: eventoId, checkoutId: checkout.id, checkoutChave: checkout.chave, userId: checkout.userId, plano: checkout.plano, valorCentavos, em: new Date(agora).toISOString() },
      ...this.pagamentos,
    ].slice(0, LIMITE_PAGAMENTOS);
    this.checkouts = this.checkouts.filter((item) => item.id !== checkout.id);
    const marcaRegistros = this.registros.ultimo();
    this.registrarLog("pagamento", `confirmado: ${checkout.plano} ${valorCentavos} centavos; plano até ${pessoa.planoAte}`, checkout.userId);
    this.desfazerPromocao = () => {
      pessoa.plano = planoAntes;
      pessoa.planoAte = ateAntes;
      this.checkouts = checkoutsAntes;
      this.pagamentos = pagamentosAntes;
      this.eventos = eventosAntes;
      this.registros.descartarDepois(marcaRegistros);
    };
    void this.persistir().catch(() => {});
    return "promovido";
  }

  confirmarPromocao() {
    this.desfazerPromocao = null;
  }

  reverterPromocao() {
    const desfazer = this.desfazerPromocao;
    this.desfazerPromocao = null;
    desfazer?.();
  }

  confirmarValor() {
    this.desfazerValor = null;
  }

  reverterValor() {
    const desfazer = this.desfazerValor;
    this.desfazerValor = null;
    desfazer?.();
  }

  async garantirGravado(): Promise<void> {
    // Uma segunda tentativa se a primeira escrita falhar.
    try {
      await this.persistir();
    } catch {
      await this.persistir();
    }
    // Registros são acessórios: uma falha neles não desfaz a operação de quem chamou.
    await this.registros.gravado().catch(() => {});
  }

  anuncioAtual(agora = Date.now()): Anuncio | null {
    if (!this.anuncio || Date.parse(this.anuncio.ate) <= agora) return null;
    return this.anuncio;
  }

  mensagensEsperaAtuais(): MensagensEspera {
    return { ...this.mensagensEspera };
  }

  atividadeVisualAtual(): AtividadeVisual {
    return { ...this.atividadeVisual };
  }

  definirAtividadeVisual(bruto: unknown, adminId: string): boolean {
    const atividade = limparAtividadeVisual(bruto);
    if (!atividade) return false;
    this.atividadeVisual = atividade;
    this.anotar(adminId, "atividade-visual", `${atividade.indicador}:${atividade.movimento}`);
    void this.persistir().catch(() => {});
    return true;
  }

  definirMensagensEspera(bruto: unknown, adminId: string): boolean {
    const mensagens = limparMensagensEspera(bruto);
    if (!mensagens) return false;
    this.mensagensEspera = mensagens;
    this.anotar(adminId, "mensagens-espera", Object.keys(mensagens).join(",") || "padrao");
    void this.persistir().catch(() => {});
    return true;
  }

  publicarAnuncio(texto: string, horas: number, adminId: string, nivel: unknown = "info") {
    const limpo = textoDoAnuncio(texto);
    if (!limpo) return null;
    this.anuncio = {
      id: crypto.randomUUID(),
      texto: limpo,
      ate: new Date(Date.now() + horas * 3_600_000).toISOString(),
      nivel: nivelDe(nivel),
    };
    this.anotar(adminId, "anuncio", this.anuncio.id);
    void this.persistir().catch(() => {});
    return this.anuncio;
  }

  // Níveis de modelo que o admin desligou (lib/tutor/modelos.ts). O nível base nunca entra.
  modelosDesligadosAtuais(): IdModelo[] {
    return [...this.modelosDesligados];
  }

  definirModeloLigado(id: IdModelo, ligado: boolean, adminId: string): boolean {
    if (id === MODELO_BASE && !ligado) return false;
    const outros = this.modelosDesligados.filter((item) => item !== id);
    this.modelosDesligados = limparDesligados(ligado ? outros : [...outros, id]);
    this.anotar(adminId, "modelo", `${id}:${ligado ? "ligado" : "desligado"}`);
    void this.persistir().catch(() => {});
    return true;
  }

  manutencaoAtual(): Manutencao {
    return { ...this.manutencao };
  }

  definirManutencao(bruto: Partial<Manutencao>, adminId: string) {
    this.manutencao = limparManutencao(bruto);
    this.anotar(adminId, "manutencao", this.manutencao.ligada ? "ligada" : "desligada");
    this.registrarLog("manutencao", this.manutencao.ligada ? "ligada" : "desligada");
    void this.persistir().catch(() => {});
    return this.manutencao;
  }

  // Grava um evento sem conteúdo de conversa nem segredo. `userId` liga o evento à pessoa.
  registrarLog(tipo: TipoLog, detalhe: string, userId?: string, agora = Date.now()) {
    const teto = FREIO_LOG[tipo];
    // Acima do teto do minuto, o evento é descartado em silêncio.
    if (teto) {
      const chave = `${tipo}:${userId ?? "-"}`;
      const minuto = Math.floor(agora / 60_000);
      const atual = this.freioLog.get(chave);
      if (atual && atual.minuto === minuto && atual.n >= teto) return;
      if (this.freioLog.size > 5_000) this.freioLog.clear();
      this.freioLog.set(chave, atual && atual.minuto === minuto ? { minuto, n: atual.n + 1 } : { minuto, n: 1 });
    }
    this.registros.adicionar(registroDe(tipo, detalhe, agora, userId));
  }

  // Espera só o arquivo de registros (o caderno não é tocado por um log).
  registrosGravados(): Promise<void> {
    return this.registros.gravado();
  }

  listarRegistros() {
    return this.registros.recentes(80);
  }

  consultarRegistros() {
    return this.registros.recentes();
  }

  // Registros de um tipo desde `desde` (ms), do mais velho ao mais novo, sem varrer o arquivo inteiro.
  registrosDoTipo(tipo: TipoLog, desde: number) {
    return this.registros.doTipoDesde(tipo, desde);
  }

  // Contagem por tipo desde `desde` (ms), percorrendo só o trecho recente.
  contarRegistros(desde: number) {
    return this.registros.contarPorTipo(desde);
  }

  // Tudo o que diz respeito a uma pessoa, do mais novo ao mais velho:
  // os registros dela e as ações da equipe que a tiveram como alvo.
  linhaDoTempo(userId: string): EntradaLinha[] {
    const proprios = this.registros.doUsuario(userId);
    const acoes = this.auditoria.filter((item) => item.alvo === userId || item.alvo.startsWith(`${userId}:`));
    const saida: EntradaLinha[] = [];
    // Intercala as duas listas, ambas em ordem cronológica, andando do fim para o começo.
    let r = proprios.length - 1;
    let a = acoes.length - 1;
    while (r >= 0 || a >= 0) {
      const registro = r >= 0 ? proprios[r]! : null;
      const acao = a >= 0 ? acoes[a]! : null;
      if (registro && (!acao || registro.em >= acao.em)) {
        saida.push({ id: registro.id, em: registro.em, origem: "registro", tipo: registro.tipo, detalhe: registro.detalhe });
        r -= 1;
      } else if (acao) {
        const resto = acao.alvo.slice(userId.length + 1);
        saida.push({ id: acao.id, em: acao.em, origem: "auditoria", tipo: "auditoria", acao: acao.acao, detalhe: resto, adminId: acao.adminId });
        a -= 1;
      }
    }
    return saida;
  }

  recadoDe(userId: string, agora = Date.now()): Anuncio | null {
    const recado = this.recados[userId];
    if (!recado || Date.parse(recado.ate) <= agora) return null;
    return recado;
  }

  publicarRecado(userId: string, texto: string, horas: number, nivel: unknown, adminId: string) {
    const limpo = textoDoAnuncio(texto);
    if (!limpo || !this.pessoaExistente(userId)) return null;
    const recado: Anuncio = {
      id: crypto.randomUUID(),
      texto: limpo,
      ate: new Date(Date.now() + Math.min(168, Math.max(1, horas)) * 3_600_000).toISOString(),
      nivel: nivelDe(nivel),
    };
    this.recados = { ...this.recados, [userId]: recado };
    this.anotar(adminId, "recado", userId);
    void this.persistir().catch(() => {});
    return recado;
  }

  // Subir a época derruba os tokens já emitidos. O admin não revoga a própria sessão por aqui.
  revogarSessao(userId: string, adminId: string) {
    if (!this.pessoaExistente(userId) || userId === adminId) return false;
    this.epocas[userId] = this.epocaSessao(userId) + 1;
    this.anotar(adminId, "sessao", userId);
    void this.persistir().catch(() => {});
    return true;
  }

  apagarAnuncio(adminId: string) {
    this.anuncio = null;
    this.anotar(adminId, "anuncio", "apagado");
    void this.persistir().catch(() => {});
  }

  listarPagamentos() {
    return this.pagamentos.slice(0, 40);
  }

  listarAuditoria() {
    return this.auditoria.slice(-40).reverse();
  }

  consultarAuditoria() {
    return this.auditoria.slice().reverse();
  }

  private anotar(adminId: string, acao: string, alvo: string, agora = Date.now()) {
    this.auditoria = [...this.auditoria, { id: crypto.randomUUID(), adminId, acao, alvo, em: new Date(agora).toISOString() }].slice(-LIMITE_AUDITORIA);
  }

  gravado(): Promise<void> {
    return this.ultimaGravacao;
  }

  // `alteracoes` grava um estado novo antes de aplicá-lo na memória: se o disco falhar, a memória fica como estava.
  private async gravarEstado(alteracoes: Partial<Caderno> = {}): Promise<void> {
    const dados = JSON.stringify({
      chats: this.chats,
      perfis: this.perfis,
      contas: this.contas,
      epocas: this.epocas,
      pessoas: this.pessoas,
      cotas: this.cotas,
      checkouts: this.checkouts,
      pagamentos: this.pagamentos,
      anuncio: this.anuncio,
      auditoria: this.auditoria,
      eventos: this.eventos,
      descontos: this.descontos,
      mensagensEspera: this.mensagensEspera,
      atividadeVisual: this.atividadeVisual,
      manutencao: this.manutencao,
      modelosDesligados: this.modelosDesligados,
      // Registros vivem em `<caderno>.registros`; aqui só sobra a cópia legada até migrar.
      registros: this.registrosLegados.length ? this.registrosLegados : undefined,
      recados: this.recados,
      resets: this.resets,
      notas: this.notas,
      extras: this.extras,
      ...alteracoes,
    });
    await mkdir(path.dirname(this.arquivo), { recursive: true });
    // Escreve num .tmp e renomeia: uma queda no meio não deixa o caderno pela metade.
    const temporario = `${this.arquivo}.tmp`;
    await writeFile(temporario, cifrar(dados));
    await rename(temporario, this.arquivo);
  }

  // Uma escrita por vez, e no máximo uma esperando. O arquivo sai cifrado.
  private persistir() {
    // Já tem uma esperando: pega carona nela, que vai serializar o estado mais novo.
    if (this.esperando) return this.ultimaGravacao;
    this.esperando = true;
    const gravacao = this.fila.then(() => {
      this.esperando = false;
      return this.gravarEstado();
    });
    this.ultimaGravacao = gravacao;
    this.fila = gravacao.catch(() => {});
    return gravacao;
  }
}

export function caminhoDoCaderno(cwd = process.cwd(), extra = process.env.YOKA_CADERNO) {
  const escolhido = extra?.trim();
  // O caderno existe apenas em execução; não deve entrar no rastreamento do build.
  if (!escolhido) return path.join(/* turbopackIgnore: true */ cwd, "data", "study.json");
  return path.isAbsolute(escolhido) ? escolhido : path.join(/* turbopackIgnore: true */ cwd, escolhido);
}

export async function diarioAtual() {
  const slot = slotCaderno();
  if (!slot.atual) {
    // Se a abertura falhar, o slot volta a null e a próxima chamada tenta de novo.
    slot.atual = DiarioArquivo.abrir(caminhoDoCaderno()).catch((erro) => {
      slot.atual = null;
      throw erro;
    });
  }
  return slot.atual;
}
