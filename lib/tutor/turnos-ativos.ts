export type TurnoAtivo = { signal: AbortSignal; terminou: Promise<void> };

export const turnosEmAndamento = new Map<string, TurnoAtivo>();
