import { ROTULO_ACAO, ROTULO_LOG, tipoDoLog, type TipoLog } from "./log";

export const FUSO_ADMIN = "America/Sao_Paulo";
export const DIAS_ATIVIDADE = 14;

export type TipoLinha = TipoLog | "auditoria";

// Uma linha da linha do tempo de uma pessoa: registro dela ou ação da equipe sobre ela.
export type EntradaLinha = {
  id: string;
  em: string;
  origem: "registro" | "auditoria";
  tipo: TipoLinha;
  detalhe: string;
  acao?: string;
  adminId?: string;
};
export type DiaAtividade = { dia: string; total: number; estudo: number; alertas: number };

// Tipos que pintam o dia como alerta no gráfico de atividade.
const ALERTAS = new Set<TipoLog>(["tutor-falha", "gateway", "email-falha", "login-recusado", "cota", "webhook-recusado"]);

export function tipoDaLinha(bruto: string | null): TipoLinha | null {
  if (bruto === "auditoria") return "auditoria";
  return tipoDoLog(bruto);
}

export function rotuloDaEntrada(entrada: Pick<EntradaLinha, "tipo" | "acao">): string {
  if (entrada.tipo === "auditoria") return ROTULO_ACAO[entrada.acao ?? ""] ?? entrada.acao ?? "Ação da equipe";
  return ROTULO_LOG[entrada.tipo] ?? entrada.tipo;
}

export function ehAlerta(entrada: Pick<EntradaLinha, "tipo" | "detalhe">): boolean {
  if (entrada.tipo === "auditoria") return false;
  // Turno só vira alerta quando a pergunta voltou para a cota (turno falhou, foi cancelado ou recusado).
  if (entrada.tipo === "turno") return entrada.detalhe.startsWith("pergunta devolvida");
  return ALERTAS.has(entrada.tipo);
}

// en-CA formata como AAAA-MM-DD, que dá para comparar como texto (dia < primeiro).
const formatoDia = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO_ADMIN });

export function diaEmSp(instante: number): string {
  return formatoDia.format(instante);
}

// Eventos por dia de São Paulo nos últimos `dias` dias, do mais antigo para hoje.
// `entradas` vem do mais novo ao mais velho; a varredura para no primeiro dia fora da janela.
export function atividadePorDia(entradas: readonly Pick<EntradaLinha, "em" | "tipo" | "detalhe">[], agora: number, dias = DIAS_ATIVIDADE): DiaAtividade[] {
  const chaves: string[] = [];
  for (let passo = dias - 1; passo >= 0; passo -= 1) chaves.push(diaEmSp(agora - passo * 86_400_000));
  const mapa = new Map(chaves.map((dia) => [dia, { dia, total: 0, estudo: 0, alertas: 0 }]));
  const primeiro = chaves[0]!;
  for (const entrada of entradas) {
    const instante = Date.parse(entrada.em);
    if (!Number.isFinite(instante)) continue;
    const dia = diaEmSp(instante);
    if (dia < primeiro) break;
    const alvo = mapa.get(dia);
    if (!alvo) continue;
    alvo.total += 1;
    if (ehAlerta(entrada)) alvo.alertas += 1;
    else if (entrada.tipo === "turno") alvo.estudo += 1;
  }
  return chaves.map((dia) => mapa.get(dia)!);
}
