import { diarioAtual } from "@/lib/diario/arquivo";
import { inicioDoDiaEmSaoPaulo } from "@/lib/planos/planos";
import { garantirTemaDaSemana } from "@/lib/redacao/tema-semana";
import { gerarSimuladoDoDia } from "./do-dia";

const INTERVALO_MS = 20 * 60_000;
const HORA_DE_GERAR_MS = 4 * 3_600_000;

type EstadoAgendador = { ativo: boolean; timer: ReturnType<typeof setTimeout> | null };
type AmbienteGlobal = typeof globalThis & { __yokaSimuladoAgendador?: EstadoAgendador };

function estado(): EstadoAgendador {
  const global = globalThis as AmbienteGlobal;
  return global.__yokaSimuladoAgendador ??= { ativo: false, timer: null };
}

export function horaDeGerar(agora = Date.now()): boolean {
  return agora - inicioDoDiaEmSaoPaulo(agora) >= HORA_DE_GERAR_MS;
}

async function passagem() {
  const diario = await diarioAtual();
  await garantirTemaDaSemana(diario);
  if (!horaDeGerar()) return;
  await gerarSimuladoDoDia(diario);
}

function agendar(atual: EstadoAgendador, espera: number) {
  const timer = setTimeout(() => {
    atual.timer = null;
    void passagem()
      .catch(() => { console.error("[simulado] Não consegui gerar o simulado do dia."); })
      .finally(() => {
        if (atual.ativo) agendar(atual, INTERVALO_MS);
      });
  }, espera);
  timer.unref?.();
  atual.timer = timer;
}

export function iniciarAgendadorSimulado(): boolean {
  const atual = estado();
  if (atual.ativo) return false;
  atual.ativo = true;
  agendar(atual, 90_000);
  return true;
}

export function pararAgendadorSimulado() {
  const atual = estado();
  atual.ativo = false;
  if (atual.timer) clearTimeout(atual.timer);
  atual.timer = null;
}
