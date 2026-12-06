import { planoPorId, acrescentarMes, type IdPlano } from "@/lib/planos/planos";

const PLANOS_VALIDOS = new Set<IdPlano>(["livre", "estudo", "foco", "tutor"]);

export function planoPedido(valor: unknown): IdPlano | null {
  return typeof valor === "string" && PLANOS_VALIDOS.has(valor as IdPlano) ? (valor as IdPlano) : null;
}

export function aplicarPessoa(
  diario: {
    definirPlano: (id: string, plano: IdPlano, ate: string | null, adminId: string) => void;
    bloquear: (
      id: string,
      bloqueada: boolean,
      adminId: string,
      extra?: { motivo?: string; horas?: number | null },
    ) => void;
  },
  alvo: string,
  adminId: string,
  corpo: { bloqueada?: unknown; plano?: unknown; motivo?: unknown; horas?: unknown; dias?: unknown },
  planoAtual?: IdPlano,
): string | null {
  const querPausa = typeof corpo.bloqueada === "boolean";
  let horas: number | null = null;
  if (querPausa && corpo.bloqueada === true) {
    if (alvo === adminId) return "Você não pode bloquear a própria conta.";
    horas = corpo.horas === undefined || corpo.horas === null || corpo.horas === "" ? null : Number(corpo.horas);
    if (horas !== null && (!Number.isInteger(horas) || horas < 1 || horas > 8760)) {
      return "O prazo fica entre 1 hora e um ano, ou em branco.";
    }
  }

  let plano: IdPlano | null = null;
  if (corpo.plano !== undefined) {
    const pedido = planoPedido(corpo.plano);
    if (!pedido) return "Plano desconhecido.";
    plano = pedido;
  }

  const pediuDias = corpo.dias !== undefined && corpo.dias !== null && corpo.dias !== "";
  const dias = pediuDias ? Number(corpo.dias) : null;
  if (pediuDias && (dias === null || !Number.isInteger(dias) || dias < 1 || dias > 365)) {
    return "A extensão fica entre 1 e 365 dias.";
  }
  const planoFinal = plano ?? planoAtual ?? null;
  if (dias !== null && planoFinal === "livre") return "O plano Livre não tem data para estender.";

  if (querPausa && typeof corpo.bloqueada === "boolean") {
    diario.bloquear(alvo, corpo.bloqueada, adminId, {
      motivo: typeof corpo.motivo === "string" ? corpo.motivo : "",
      horas,
    });
  }
  if (plano) {
    diario.definirPlano(alvo, planoPorId(plano).id, plano === "livre" ? null : acrescentarMes(), adminId);
  }
  return null;
}
