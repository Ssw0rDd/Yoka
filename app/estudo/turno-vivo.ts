import { useEffect, useState } from "react";
import type { ChatPublico, ResumoChat } from "@/lib/diario/diario";
import type { Entrada } from "@/lib/tutor/types";
import type { Pendente } from "./conversa";
import type { ImagemAnexada } from "./imagem-envio";
import type { EtapaVista } from "./pensamento";

export type TurnoVivo = { pendente: Pendente | null; parcial: string; etapas: EtapaVista[]; pensouPor: number; userId: string | null };

const PARADO: TurnoVivo = { pendente: null, parcial: "", etapas: [], pensouPor: 0, userId: null };
let estado: TurnoVivo = PARADO;
const ouvintes = new Set<() => void>();

function publicar(novo: TurnoVivo) {
  estado = novo;
  for (const ouvinte of ouvintes) ouvinte();
}

export function lerTurno(): TurnoVivo {
  return estado;
}

export const turno: { trava: boolean; controle: AbortController | null; userId: string | null } = { trava: false, controle: null, userId: null };

let geracao = 0;

export function turnoVigente(id: number): boolean {
  return id !== 0 && id === geracao;
}

export function comecarTurno(pendente: Pendente, userId: string, controle: AbortController): number {
  geracao += 1;
  turno.controle = controle;
  turno.userId = userId;
  publicar({ pendente, parcial: "", etapas: [], pensouPor: 0, userId });
  return geracao;
}

export function mudarTurno(id: number, parte: Partial<Omit<TurnoVivo, "userId">>) {
  if (turnoVigente(id)) publicar({ ...estado, ...parte });
}

export function encerrarTurno(id: number) {
  if (!turnoVigente(id)) return;
  turno.trava = false;
  turno.controle = null;
  turno.userId = null;
  publicar(PARADO);
}

let contaDosRecentes: string | null = null;

export function prepararConta(userId: string) {
  if (turno.userId && turno.userId !== userId) {
    geracao += 1;
    turno.controle?.abort();
    turno.trava = false;
    turno.controle = null;
    turno.userId = null;
    publicar(PARADO);
  }
  if (contaDosRecentes !== userId) {
    recentes.clear();
    contaDosRecentes = userId;
  }
}

export function useTurnoVivo(userId: string): TurnoVivo {
  const [vivo, setVivo] = useState(lerTurno);
  useEffect(() => {
    const ouvir = () => setVivo(lerTurno());
    ouvintes.add(ouvir);
    ouvir();
    return () => {
      ouvintes.delete(ouvir);
    };
  }, []);
  return vivo.userId === null || vivo.userId === userId ? vivo : PARADO;
}

export type FimOk = { entrada: Entrada; destino: ChatPublico; inicio: number; escreveuEm: number; etapas: EtapaVista[] };
export type FimErro = { entrada: Entrada; destino: ChatPublico; nomeLocal: string; devolve: string; imagemEnviada: ImagemAnexada | null };
export type DonoDoTurno = {
  userId: string;
  concluiu: (novo: ChatPublico, fim: FimOk) => void;
  falhou: (falha: unknown, fim: FimErro) => void;
  reconciliar: () => void;
};

let dono: DonoDoTurno | null = null;

export function tornarDono(novo: DonoDoTurno): () => void {
  dono = novo;
  novo.reconciliar();
  return () => {
    if (dono === novo) dono = null;
  };
}

export function donoDoTurno(id: number, userId: string): DonoDoTurno | null {
  return turnoVigente(id) && dono?.userId === userId ? dono : null;
}

const recentes = new Map<string, ChatPublico>();
const TETO_RECENTES = 30;

export function guardarRecente(chat: ChatPublico) {
  recentes.delete(chat.id);
  recentes.set(chat.id, chat);
  if (recentes.size > TETO_RECENTES) recentes.delete(recentes.keys().next().value!);
}

export function esquecerRecente(id: string) {
  recentes.delete(id);
}

export function chatMaisNovo<T extends ChatPublico | null>(chat: T): T {
  if (!chat) return chat;
  const guardado = recentes.get(chat.id);
  return guardado && guardado.updatedAt > chat.updatedAt ? (guardado as T) : chat;
}

export function resumosMaisNovos(lista: ResumoChat[], resumir: (chat: ChatPublico) => ResumoChat): ResumoChat[] {
  if (!recentes.size) return lista;
  let mudou = false;
  const saida = lista.map((item) => {
    const guardado = recentes.get(item.id);
    if (!guardado || guardado.updatedAt <= item.updatedAt) return item;
    mudou = true;
    return resumir(guardado);
  });
  return mudou ? saida.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0)) : lista;
}
