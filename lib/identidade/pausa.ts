export type Pausa = { motivo: string | null; ate: string | null };

const quando = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});

const dia = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "long",
  timeZone: "America/Sao_Paulo",
});

export function instanteDaPausa(ate: string | null): number | null {
  if (!ate) return null;
  const fim = Date.parse(ate);
  return Number.isFinite(fim) ? fim : null;
}

export function relogioEmSaoPaulo(iso: string): string {
  const fim = instanteDaPausa(iso);
  return fim === null ? "" : quando.format(new Date(fim));
}

export function diaEmSaoPauloTexto(iso: string): string {
  const fim = instanteDaPausa(iso);
  return fim === null ? "" : dia.format(new Date(fim));
}

export function esperaDaPausa(ate: string | null, agora = Date.now()): number | null {
  const fim = instanteDaPausa(ate);
  if (fim === null) return null;
  return Math.max(0, fim - agora);
}

export function verificacaoPendente(ate: string | null, agora: number, feitas: readonly string[]): string | null {
  if (!ate || esperaDaPausa(ate, agora) !== 0 || feitas.includes(ate)) return null;
  return ate;
}

export function textoDaPausa(pausa: Pausa) {
  const motivo = pausa.motivo ?? "A equipe pausou o acesso ao estudo enquanto revisa a sua conta.";
  const fim = instanteDaPausa(pausa.ate);
  const prazo = fim === null ? "Ainda sem data para voltar." : `Volta em ${quando.format(new Date(fim))}.`;
  const avisoPrazo = fim === null ? "" : ` até ${quando.format(new Date(fim))}`;
  const avisoMotivo = pausa.motivo ? ` Motivo: ${pausa.motivo}` : "";
  return {
    titulo: "Sua conta está pausada",
    motivo,
    prazo,
    aviso: `A equipe bloqueou sua conta${avisoPrazo}.${avisoMotivo}`,
  };
}

export function pausaDoCorpo(corpo: unknown): Pausa | null {
  if (!corpo || typeof corpo !== "object") return null;
  const erro = (corpo as { error?: { code?: unknown; motivo?: unknown; ate?: unknown } }).error;
  if (erro?.code !== "BLOQUEIO") return null;
  return {
    motivo: typeof erro.motivo === "string" && erro.motivo ? erro.motivo : null,
    ate: typeof erro.ate === "string" && erro.ate ? erro.ate : null,
  };
}

export function pausaAoRenovar(pausa: Pausa | null, token: number, visto: number): { pausa: Pausa | null; visto: number } {
  if (token === visto) return { pausa, visto };
  return { pausa: null, visto: token };
}

export function publicarPausa(corpo: unknown): Pausa | null {
  const pausa = pausaDoCorpo(corpo);
  if (pausa && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("yoka-pausa", { detail: pausa }));
  }
  return pausa;
}
