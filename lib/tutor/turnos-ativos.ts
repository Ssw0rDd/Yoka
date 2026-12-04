export type TurnoAtivo = { signal: AbortSignal; terminou: Promise<void> };

// Compartilhado pela geração e pelas edições de provas no mesmo processo.
export const turnosEmAndamento = new Map<string, TurnoAtivo>();
