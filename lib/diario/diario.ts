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
import { MATERIAS, ehMateria, exameDe, type IdMateria } from "@/lib/vestibular/catalogo";
import type { ArquivoLido } from "@/lib/arquivos/texto";

export type MensagemChat = {
  id: string;
  role: "aluno" | "tutor";
  text: string;
  turn?: TurnoPublico;
  imagem?: { id: string; descricao: string; largura?: number; altura?: number };
  arquivo?: ArquivoDaMensagem;
};

export type ArquivoDaMensagem = Omit<ArquivoLido, "texto"> & { texto?: string };

export type TentativaProva = { id: string; quando: string; score: number; itens: number };

export type LinkProva = {
  provaId: string;
  hash: string;
  criadoEm: string;
  expiraEm?: string;
  revogado: boolean;
  teto: number;
  gabarito: GabaritoItem[];
  tentativasHistoricas?: TentativaProva[];
  tentativas: TentativaProva[];
};

export type Chat = {
  id: string;
  userId: string;
  title: string;
  tituloManual?: boolean;
  createdAt: string;
  updatedAt: string;
  memory: Memoria;
  memoryCutoff?: number;
  memoryRevision?: number;
  mindMap: NoMapa[];
  messages: MensagemChat[];
  exam: Gabarito | null;
  provas: ProvaPublica[];
  desafios?: DesafioPublico[];
  desafio?: Gabarito | null;
  cartoes: Cartao[];
  desenhos: Record<string, Traco[]>;
  provaLinks?: LinkProva[];
  desafioSalas?: SalaDesafio[];
  vestibular?: VestibularChat;
};

export type VestibularChat = { exame: string; materia: IdMateria; nomeLivre?: string; dataLivre?: string };

export type ResumoChat = {
  id: string;
  title: string;
  updatedAt: string;
  lembrete: string;
  temMemoria: boolean;
  vestibular?: VestibularChat;
};

export function lerVestibularChat(bruto: unknown): VestibularChat | undefined {
  if (!bruto || typeof bruto !== "object") return undefined;
  const { exame, materia, nomeLivre, dataLivre } = bruto as Record<string, unknown>;
  const prova = typeof exame === "string" ? exameDe(exame) : null;
  if (!prova || !ehMateria(materia) || !prova.materias.includes(materia)) return undefined;
  const saida: VestibularChat = { exame: prova.id, materia };
  if (prova.id === "outro") {
    const nome = typeof nomeLivre === "string" ? nomeLivre.replace(/\s+/g, " ").trim().slice(0, 60) : "";
    if (!nome) return undefined;
    saida.nomeLivre = nome;
    if (typeof dataLivre === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dataLivre)) saida.dataLivre = dataLivre;
  }
  return saida;
}

export function nomeDoPreparo(vestibular: VestibularChat): string {
  const prova = vestibular.exame === "outro" ? vestibular.nomeLivre ?? "Concurso" : exameDe(vestibular.exame)?.sigla ?? "Prova";
  return `${prova} · ${MATERIAS[vestibular.materia].nome}`;
}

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

function semMapaNoTurno(mensagem: MensagemChat): MensagemChat {
  if (!mensagem.turn || !("mindMap" in mensagem.turn)) return mensagem;
  const turn = { ...mensagem.turn };
  delete turn.mindMap;
  return { ...mensagem, turn };
}

function semTextoDoArquivo(mensagem: MensagemChat): MensagemChat {
  if (mensagem.arquivo?.texto === undefined) return mensagem;
  const arquivo = { ...mensagem.arquivo };
  delete arquivo.texto;
  return { ...mensagem, arquivo };
}

export function normalizarChat(bruto: Chat): Chat {
  return {
    ...bruto,
    memory: { ...memoriaVazia(), ...(bruto.memory ?? {}) },
    memoryCutoff: Math.min(bruto.messages?.length ?? 0, Math.max(0, bruto.memoryCutoff ?? 0)),
    memoryRevision: Math.max(0, bruto.memoryRevision ?? 0),
    mindMap: bruto.mindMap ?? [],
    messages: (bruto.messages ?? []).map(semMapaNoTurno),
    exam: bruto.exam ?? null,
    provas: bruto.provas ?? [],
    desafios: bruto.desafios ?? [],
    desafio: bruto.desafio ?? null,
    cartoes: bruto.cartoes ?? [],
    desenhos: bruto.desenhos ?? {},
    provaLinks: bruto.provaLinks ?? [],
    desafioSalas: bruto.desafioSalas ?? [],
    vestibular: lerVestibularChat(bruto.vestibular),
  };
}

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

export function falaNoAr(mensagens: MensagemChat[]): string {
  for (let indice = mensagens.length - 1; indice >= 0; indice -= 1) {
    const mensagem = mensagens[indice];
    if (mensagem?.role !== "tutor") continue;
    return (mensagem.turn?.speechText ?? "").replace(/\s+/g, " ").trim().slice(0, 500);
  }
  return "";
}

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
    messages: trocasValidas(chat.messages).map((mensagem) => semTextoDoArquivo(semMapaNoTurno(mensagem))),
    provas: chat.provas,
    desafios: chat.desafios ?? [],
    cartoes: chat.cartoes,
    desenhos: chat.desenhos,
    salasDesafio: (chat.desafioSalas ?? []).map((sala) => ({ desafioId: sala.desafioId, codigo: sala.codigo })),
    ...(chat.vestibular ? { vestibular: chat.vestibular } : {}),
  };
}

export class Diario {
  protected chats: Chat[];

  constructor(chats: Chat[]) {
    this.chats = chats;
  }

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
          ...(chat.vestibular ? { vestibular: chat.vestibular } : {}),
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

  criar(userId: string, vestibular?: VestibularChat): Chat {
    const agora = new Date().toISOString();
    const chat: Chat = {
      id: crypto.randomUUID(),
      userId,
      title: "Chat novo",
      ...(vestibular ? { vestibular } : {}),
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
