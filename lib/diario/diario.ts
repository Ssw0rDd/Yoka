// Formato do chat e o Diario em memória. A gravação em disco fica em DiarioArquivo (arquivo.ts).
import type { DesafioPublico } from "@/lib/desafio/jogar";
import type { SalaDesafio } from "@/lib/desafio/sala";
import type {
  Cartao,
  Gabarito,
  GabaritoItem,
  Memoria,
  NoMapa,
  ProvaPublica,
  TurnoPublico,
} from "@/lib/tutor/types";
import { memoriaVazia } from "@/lib/tutor/types";
import type { Traco } from "@/lib/desenho/tracos";
import { linkVigente } from "@/lib/prova/link";

export type MensagemChat = {
  id: string;
  role: "aluno" | "tutor";
  text: string;
  turn?: TurnoPublico;
  // Só em fala do aluno com imagem. O arquivo fica em data/imagens (lib/diario/imagens.ts);
  // a descrição é o que o modelo de visão leu nela e volta ao tutor nos turnos seguintes.
  imagem?: { id: string; descricao: string };
};

export type TentativaProva = { id: string; quando: string; score: number; itens: number };

export type LinkProva = {
  provaId: string;
  hash: string;
  criadoEm: string;
  // Ausente em links antigos: o prazo é derivado de criadoEm.
  expiraEm?: string;
  revogado: boolean;
  teto: number;
  gabarito: GabaritoItem[];
  // Resultados de links anteriores; não contam no teto do link atual.
  tentativasHistoricas?: TentativaProva[];
  tentativas: TentativaProva[];
};

export type Chat = {
  id: string;
  userId: string;
  title: string;
  // true quando a pessoa renomeou. false quando o modelo nomeou e ainda pode afinar.
  // Ausente num chat antigo: o título que já está fica.
  tituloManual?: boolean;
  createdAt: string;
  updatedAt: string;
  memory: Memoria;
  // Mensagens anteriores continuam visíveis, mas deixam de entrar no contexto do tutor.
  memoryCutoff?: number;
  // Sobe a cada "esquecer"; o turno compara antes de gravar para não ressuscitar memória apagada.
  memoryRevision?: number;
  mindMap: NoMapa[];
  messages: MensagemChat[];
  // Gabarito da prova aberta. Nunca sai do servidor.
  exam: Gabarito | null;
  provas: ProvaPublica[];
  desafios?: DesafioPublico[];
  // Gabarito do desafio aberto. Nunca sai do servidor.
  desafio?: Gabarito | null;
  cartoes: Cartao[];
  // "mapa" ou "prova.<prova>.<questão>".
  desenhos: Record<string, Traco[]>;
  // Token hashed + gabarito da prova compartilhada. Nunca sai do servidor.
  provaLinks?: LinkProva[];
  desafioSalas?: SalaDesafio[];
};

export type ResumoChat = { id: string; title: string; updatedAt: string; lembrete: string; temMemoria: boolean };

// Uma linha curta da memória para a lista de chats.
export function lembreteDe(memoria: Memoria | undefined): string {
  const atual = { ...memoriaVazia(), ...(memoria ?? {}) };
  const etiquetas = [atual.subject, atual.level, atual.goal].filter(Boolean).join(" · ");
  const texto = [etiquetas, atual.summary, ...atual.strengths, ...atual.gaps].filter(Boolean).join(" — ");
  return texto.replace(/\s+/g, " ").trim().slice(0, 180);
}

export type ChatPublico = Omit<
  Chat,
  "exam" | "userId" | "tituloManual" | "memoryCutoff" | "memoryRevision" | "provaLinks" | "desafio" | "desafioSalas"
> & { salasDesafio: { desafioId: string; codigo: string }[] };

// Chats gravados antes da prova escrita não têm os campos novos.
export function normalizarChat(bruto: Chat): Chat {
  return {
    ...bruto,
    memory: { ...memoriaVazia(), ...(bruto.memory ?? {}) },
    memoryCutoff: Math.min(bruto.messages?.length ?? 0, Math.max(0, bruto.memoryCutoff ?? 0)),
    memoryRevision: Math.max(0, bruto.memoryRevision ?? 0),
    mindMap: bruto.mindMap ?? [],
    messages: bruto.messages ?? [],
    exam: bruto.exam ?? null,
    provas: bruto.provas ?? [],
    desafios: bruto.desafios ?? [],
    desafio: bruto.desafio ?? null,
    cartoes: bruto.cartoes ?? [],
    desenhos: bruto.desenhos ?? {},
    provaLinks: bruto.provaLinks ?? [],
    desafioSalas: bruto.desafioSalas ?? [],
  };
}

// Uma troca que falhou (a fala do aluno e o erro logo depois) não é conversa.
// Ela não aparece na tela e não volta para o modelo como se o tutor tivesse dito aquilo.
export function trocasValidas(mensagens: MensagemChat[]): MensagemChat[] {
  const saida: MensagemChat[] = [];
  for (const mensagem of mensagens) {
    if (mensagem.role === "tutor" && mensagem.turn?.mode === "erro") {
      if (saida.at(-1)?.role === "aluno") saida.pop();
      continue;
    }
    saida.push(mensagem);
  }
  return saida;
}

export function mensagensParaTutor(chat: Chat): MensagemChat[] {
  return trocasValidas(chat.messages.slice(chat.memoryCutoff ?? 0));
}

// Última fala do tutor, passada ao modelo quando o aluno o interrompe por voz.
export function falaNoAr(mensagens: MensagemChat[]): string {
  for (let indice = mensagens.length - 1; indice >= 0; indice -= 1) {
    const mensagem = mensagens[indice];
    if (mensagem?.role !== "tutor") continue;
    return (mensagem.turn?.speechText ?? "").replace(/\s+/g, " ").trim().slice(0, 500);
  }
  return "";
}

// O modelo só nomeia o chat enquanto a pessoa não editou o nome.
// Chat antigo, sem a marca, guarda o título que já tem.
export function aceitaTituloDoModelo(chat: { title: string; tituloManual?: boolean }): boolean {
  if (chat.tituloManual === true) return false;
  if (chat.tituloManual === false) return true;
  return chat.title === "Chat novo";
}

export function aplicarTituloDoModelo(chat: Chat, titulo: string | undefined) {
  if (!titulo || !aceitaTituloDoModelo(chat)) return;
  chat.title = titulo;
  chat.tituloManual = false;
}

export function paraCliente(chat: Chat): ChatPublico {
  return {
    id: chat.id,
    title: chat.title,
    createdAt: chat.createdAt,
    updatedAt: chat.updatedAt,
    memory: chat.memory,
    mindMap: chat.mindMap,
    messages: trocasValidas(chat.messages),
    provas: chat.provas,
    desafios: chat.desafios ?? [],
    cartoes: chat.cartoes,
    desenhos: chat.desenhos,
    salasDesafio: (chat.desafioSalas ?? []).map((sala) => ({ desafioId: sala.desafioId, codigo: sala.codigo })),
  };
}

export class Diario {
  constructor(protected chats: Chat[]) {}

  listar(userId: string): ResumoChat[] {
    return this.chats
      .filter((chat) => chat.userId === userId)
      .map((chat) => {
        const lembrete = lembreteDe(chat.memory);
        return {
          id: chat.id,
          title: chat.title,
          updatedAt: chat.updatedAt,
          lembrete,
          temMemoria: Boolean(lembrete || chat.mindMap.length || chat.cartoes.length),
        };
      })
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  }

  ler(userId: string, chatId: string): Chat | null {
    return this.chats.find((chat) => chat.id === chatId && chat.userId === userId) ?? null;
  }

  acharLinkProva(hash: string): { chat: Chat; link: LinkProva } | null {
    if (!hash) return null;
    for (const chat of this.chats) {
      const link = (chat.provaLinks ?? []).find((item) => item.hash === hash && linkVigente(item));
      if (link) return { chat, link };
    }
    return null;
  }

  acharSalaDesafio(hash: string): { chat: Chat; sala: SalaDesafio } | null {
    if (!hash) return null;
    for (const chat of this.chats) {
      const sala = (chat.desafioSalas ?? []).find((item) => item.hash === hash);
      if (sala) return { chat, sala };
    }
    return null;
  }

  criar(userId: string): Chat {
    const agora = new Date().toISOString();
    const chat: Chat = {
      id: crypto.randomUUID(),
      userId,
      title: "Chat novo",
      createdAt: agora,
      updatedAt: agora,
      memory: memoriaVazia(),
      memoryCutoff: 0,
      memoryRevision: 0,
      mindMap: [],
      messages: [],
      exam: null,
      provas: [],
      desafios: [],
      desafio: null,
      cartoes: [],
      desenhos: {},
      provaLinks: [],
      desafioSalas: [],
    };
    this.chats.push(chat);
    return chat;
  }

  gravar(userId: string, chat: Chat): boolean {
    const indice = this.chats.findIndex((item) => item.id === chat.id && item.userId === userId);
    if (indice < 0) return false;
    chat.userId = userId;
    chat.updatedAt = new Date().toISOString();
    this.chats[indice] = chat;
    return true;
  }

  apagar(userId: string, chatId: string): boolean {
    const indice = this.chats.findIndex((item) => item.id === chatId && item.userId === userId);
    if (indice < 0) return false;
    this.chats.splice(indice, 1);
    return true;
  }

  // As mensagens ficam na tela; só saem do contexto do tutor. Memória, mapa e cartões são zerados.
  esquecer(userId: string, chatId: string): Chat | null {
    const chat = this.ler(userId, chatId);
    if (!chat) return null;
    chat.memory = memoriaVazia();
    chat.memoryCutoff = chat.messages.length;
    chat.memoryRevision = (chat.memoryRevision ?? 0) + 1;
    chat.mindMap = [];
    chat.cartoes = [];
    this.gravar(userId, chat);
    return chat;
  }
}
