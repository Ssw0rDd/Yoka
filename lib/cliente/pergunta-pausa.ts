// Guarda na sessionStorage o texto que a pessoa mandou quando a conta entrou em pausa ou o envio parou,
// para devolver ao campo do mesmo chat depois. "falha" vira erro na tela; "parada" vira nota.
const CHAVE = "yoka-pergunta-pausa";

export type TomDoAviso = "falha" | "parada";

export type PerguntaDaPausa = { chatId: string; texto: string; aviso?: string; tom?: TomDoAviso };

type Leitura = { getItem(chave: string): string | null };
type Gravacao = { setItem(chave: string, valor: string): void };
type Apagar = { removeItem(chave: string): void };

function avisoCurto(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const texto = valor.trim();
  if (!texto || texto.length > 240) return null;
  return texto;
}

// BLOQUEIO já tem a tela própria e CANCELADO foi a pessoa que pediu; nenhum dos dois vira aviso.
export function avisoDaFalha(codigo: string, mensagem: string): string | null {
  if (codigo === "BLOQUEIO" || codigo === "CANCELADO") return null;
  return avisoCurto(mensagem);
}

export function avisoDaParada(codigo: string, mensagem: string): string | null {
  if (codigo !== "CANCELADO") return null;
  return avisoCurto(mensagem);
}

export function destinoDoAvisoRecuperado(aviso: string | null, tom: TomDoAviso | null): "erro" | "nota" | "nenhum" {
  if (!aviso) return "nenhum";
  return tom === "parada" ? "nota" : "erro";
}

export function avisoAoRecuperarPergunta(campo: string, chatAberto: string | null, guardada: PerguntaDaPausa | null): string | null {
  if (campo || !guardada || !chatAberto || guardada.chatId !== chatAberto) return null;
  if (!guardada.texto.trim()) return null;
  return avisoCurto(guardada.aviso);
}

export function guardarTextoNaPausa(codigo: string, tipo: string): boolean {
  return codigo === "BLOQUEIO" && tipo === "fala";
}

export function guardarTextoAoVoltarCampo(tipo: string): boolean {
  return tipo === "fala";
}

export function textoQueVoltaAoCampo(atual: string, enviado: string): string {
  return atual.trim() ? atual : enviado;
}

// O que vem da sessionStorage é tratado como entrada qualquer: formato errado vira null.
export function interpretarPerguntaDaPausa(bruto: string | null): PerguntaDaPausa | null {
  if (!bruto) return null;
  try {
    const valor: unknown = JSON.parse(bruto);
    if (!valor || typeof valor !== "object") return null;
    const chatId = (valor as { chatId?: unknown }).chatId;
    const texto = (valor as { texto?: unknown }).texto;
    if (typeof chatId !== "string" || chatId.length === 0 || chatId.length > 80) return null;
    if (typeof texto !== "string") return null;
    const limpo = texto.trim();
    if (!limpo || limpo.length > 4000) return null;
    const aviso = avisoCurto((valor as { aviso?: unknown }).aviso);
    const tom = (valor as { tom?: unknown }).tom === "parada" ? "parada" : null;
    if (!aviso) return { chatId, texto };
    return tom ? { chatId, texto, aviso, tom } : { chatId, texto, aviso };
  } catch {
    return null;
  }
}

export function textoDaPerguntaNaPausa(campo: string, chatAberto: string | null, guardada: PerguntaDaPausa | null): string {
  if (campo) return campo;
  if (!guardada || !chatAberto || guardada.chatId !== chatAberto) return campo;
  const texto = guardada.texto.trim();
  if (!texto || texto.length > 4000) return campo;
  return guardada.texto;
}

export function textoAoEditarPergunta(guardada: PerguntaDaPausa | null, chatAberto: string | null, texto: string): "apagar" | "gravar" | "manter" {
  if (!guardada || !chatAberto || guardada.chatId !== chatAberto) return "manter";
  if (!texto.trim() || texto.trim().length > 4000) return "apagar";
  if (texto === guardada.texto) return "manter";
  return "gravar";
}

export function copiaAoEditarPergunta(guardada: PerguntaDaPausa | null, chatAberto: string | null, texto: string): { aviso: string | null; tom: TomDoAviso | null } {
  if (!guardada || !chatAberto || guardada.chatId !== chatAberto) return { aviso: null, tom: null };
  if (guardada.tom === "parada" && texto !== guardada.texto) return { aviso: null, tom: null };
  return { aviso: guardada.aviso ?? null, tom: guardada.tom ?? null };
}

export function limparNotaAoEditar(nota: string, textoMudou: boolean, notaDeParada: string): boolean {
  return textoMudou && nota !== "" && nota === notaDeParada;
}

export function campoAoTrocarChat(campo: string, chatQueSai: string | null, chatQueEntra: string | null, guardada: PerguntaDaPausa | null): "limpar" | "manter" {
  if (!guardada || !campo || campo !== guardada.texto) return "manter";
  if (!chatQueEntra || guardada.chatId === chatQueEntra) return "manter";
  if (chatQueSai && chatQueSai !== guardada.chatId) return "manter";
  return "limpar";
}

export function lerPerguntaDaPausa(storage: Leitura): PerguntaDaPausa | null {
  try {
    return interpretarPerguntaDaPausa(storage.getItem(CHAVE));
  } catch {
    return null;
  }
}

export function gravarPerguntaDaPausa(storage: Gravacao, chatId: string, texto: string, aviso: string | null = null, tom: TomDoAviso | null = null): void {
  const limpo = texto.trim();
  if (!chatId || chatId.length > 80 || !limpo || limpo.length > 4000) return;
  const avisoLimpo = avisoCurto(aviso);
  const corpo: PerguntaDaPausa = avisoLimpo
    ? (tom === "parada" ? { chatId, texto, aviso: avisoLimpo, tom } : { chatId, texto, aviso: avisoLimpo })
    : { chatId, texto };
  try {
    storage.setItem(CHAVE, JSON.stringify(corpo));
  } catch {
    // Armazenamento cheio ou bloqueado: a pausa segue, só sem a cópia.
  }
}

export function consumirAvisoDaPausa(storage: Leitura & Gravacao): void {
  const atual = lerPerguntaDaPausa(storage);
  if (!atual?.aviso) return;
  gravarPerguntaDaPausa(storage, atual.chatId, atual.texto, null);
}

export function apagarPerguntaDaPausa(storage: Apagar): void {
  try {
    storage.removeItem(CHAVE);
  } catch {
    // Sem acesso ao armazenamento, não há o que apagar.
  }
}

// Leitura para useSyncExternalStore: o snapshot precisa ser o mesmo objeto enquanto o texto guardado não muda.
let memoria: { bruto: string | null; valor: PerguntaDaPausa | null } | null = null;
const ouvintes = new Set<() => void>();

function storageDaAba(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

export function lerPerguntaDaPausaNoNavegador(): PerguntaDaPausa | null {
  const storage = storageDaAba();
  let bruto: string | null = null;
  try {
    bruto = storage?.getItem(CHAVE) ?? null;
  } catch {
    bruto = null;
  }
  if (memoria && memoria.bruto === bruto) return memoria.valor;
  const valor = interpretarPerguntaDaPausa(bruto);
  memoria = { bruto, valor };
  return valor;
}

export function ouvirPerguntaDaPausa(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  return () => ouvintes.delete(ouvinte);
}

// Snapshot do servidor, onde não há sessionStorage.
export function semPerguntaDaPausa(): null {
  return null;
}

function avisar() {
  memoria = null;
  ouvintes.forEach((ouvinte) => ouvinte());
}

export function gravarPerguntaDaPausaNoNavegador(chatId: string, texto: string, aviso: string | null = null, tom: TomDoAviso | null = null): void {
  const storage = storageDaAba();
  if (!storage) return;
  gravarPerguntaDaPausa(storage, chatId, texto, aviso, tom);
  avisar();
}

export function consumirAvisoDaPausaNoNavegador(): void {
  const storage = storageDaAba();
  if (!storage) return;
  consumirAvisoDaPausa(storage);
  avisar();
}

export function apagarPerguntaDaPausaNoNavegador(): void {
  const storage = storageDaAba();
  if (!storage) return;
  apagarPerguntaDaPausa(storage);
  avisar();
}
