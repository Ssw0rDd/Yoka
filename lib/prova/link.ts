import type { Chat, LinkProva, TentativaProva } from "@/lib/diario/diario";
import type { ItemGabarito } from "./corrigir";

// Link público de prova: prazo, revogação e tentativas registradas. O token só existe como hash.
export const TETO_TENTATIVAS = 80;
export const PRAZO_LINK_MS = 7 * 24 * 60 * 60 * 1000;

function instanteIso(valor: string | undefined): number | null {
  if (!valor) return null;
  const instante = Date.parse(valor);
  if (!Number.isFinite(instante)) return null;
  // Só aceita ISO canônico; qualquer outro formato salvo invalida o link.
  return new Date(instante).toISOString() === valor ? instante : null;
}

// O prazo derivado mantém links antigos compatíveis sem deixá-los eternos.
// Mesmo que um prazo salvo seja maior, sete dias desde a criação é o teto.
export function prazoDoLink(link: LinkProva): string | null {
  const criado = instanteIso(link.criadoEm);
  if (criado === null) return null;
  const teto = criado + PRAZO_LINK_MS;
  if (!Number.isFinite(teto) || teto > 8_640_000_000_000_000) return null;
  const salvo = link.expiraEm === undefined ? teto : instanteIso(link.expiraEm);
  if (salvo === null) return null;
  return new Date(Math.min(teto, salvo)).toISOString();
}

export function linkVigente(link: LinkProva, agora = Date.now()): boolean {
  const prazo = prazoDoLink(link);
  return !link.revogado && prazo !== null && agora < Date.parse(prazo);
}

export function linkAtivo(chat: Chat, provaId: string): LinkProva | null {
  return (chat.provaLinks ?? []).findLast((item) => item.provaId === provaId && linkVigente(item)) ?? null;
}

export function gravarLink(chat: Chat, provaId: string, hash: string, gabarito: ItemGabarito[]): LinkProva {
  const agoraMs = Date.now();
  const agora = new Date(agoraMs).toISOString();
  const anteriores = (chat.provaLinks ?? []).filter((item) => item.provaId === provaId);
  // As tentativas dos links antigos passam para o novo sem o gabarito, para o histórico não sumir.
  const historico = tentativasUnicas(anteriores.flatMap(resumoDasTentativas));
  const novo: LinkProva = {
    provaId,
    hash,
    criadoEm: agora,
    expiraEm: new Date(agoraMs + PRAZO_LINK_MS).toISOString(),
    revogado: false,
    teto: TETO_TENTATIVAS,
    gabarito,
    ...(historico.length ? { tentativasHistoricas: historico } : {}),
    tentativas: [],
  };
  // Fecha referências já abertas e compacta todos os gabaritos antigos.
  for (const anterior of anteriores) anterior.revogado = true;
  chat.provaLinks = (chat.provaLinks ?? []).filter((item) => item.provaId !== provaId);
  chat.provaLinks.push(novo);
  return novo;
}

export function revogarLink(chat: Chat, provaId: string): boolean {
  const link = linkAtivo(chat, provaId);
  if (!link) return false;
  link.revogado = true;
  return true;
}

export function registrarTentativa(link: LinkProva, score: number): TentativaProva | "cheio" {
  if (!linkVigente(link)) return "cheio";
  if (link.tentativas.length >= link.teto) return "cheio";
  const tentativa: TentativaProva = {
    id: crypto.randomUUID(),
    quando: new Date().toISOString(),
    score,
    itens: link.gabarito.length,
  };
  link.tentativas.push(tentativa);
  return tentativa;
}

export function resumoDasTentativas(link: LinkProva): TentativaProva[] {
  return tentativasUnicas([...(link.tentativasHistoricas ?? []), ...link.tentativas])
    .map(({ id, quando, score, itens }) => ({ id, quando, score, itens }));
}

function tentativasUnicas(tentativas: TentativaProva[]): TentativaProva[] {
  const ids = new Set<string>();
  return tentativas.filter((item) => {
    if (ids.has(item.id)) return false;
    ids.add(item.id);
    return true;
  });
}
