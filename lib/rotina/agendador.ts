import { diarioAtual } from "@/lib/diario/arquivo";
import { smtpPronto } from "./envio";
import { processarLembrete } from "./processar";

// Agendador do recado semanal por e-mail: uma passagem por hora sobre quem ligou a rotina por e-mail.
const PRIMEIRA_PASSAGEM_MS = 60_000;
const INTERVALO_MS = 60 * 60_000;

type EstadoAgendador = { ativo: boolean; executando: boolean; timer: ReturnType<typeof setTimeout> | null };
type AmbienteGlobal = typeof globalThis & { __yokaRotinaAgendador?: EstadoAgendador };

// O Next pode carregar este módulo mais de uma vez; o estado em globalThis evita dois timers no mesmo processo.
function estado(): EstadoAgendador {
  const global = globalThis as AmbienteGlobal;
  return global.__yokaRotinaAgendador ??= { ativo: false, executando: false, timer: null };
}

async function passagem(atual: EstadoAgendador) {
  if (!smtpPronto()) return;
  const diario = await diarioAtual();
  for (const userId of new Set(diario.idsComRotinaEmail())) {
    if (!atual.ativo) break;
    try {
      if (await processarLembrete(userId) === "falhou") {
        console.error("[rotina] O servidor de e-mail não confirmou um lembrete.");
      }
    } catch {
      console.error("[rotina] Não consegui processar um lembrete.");
    }
  }
}

function agendar(atual: EstadoAgendador, espera: number) {
  const timer = setTimeout(() => {
    atual.timer = null;
    atual.executando = true;
    void passagem(atual)
      .catch(() => { console.error("[rotina] Não consegui verificar os lembretes."); })
      .finally(() => {
        atual.executando = false;
        if (atual.ativo) agendar(atual, INTERVALO_MS);
      });
  }, espera);
  // unref: o timer sozinho não segura o processo vivo no desligamento.
  timer.unref?.();
  atual.timer = timer;
}

export function iniciarAgendador(): boolean {
  const atual = estado();
  if (atual.ativo) return false;
  atual.ativo = true;
  // Se uma passagem ainda roda, o finally dela reagenda.
  if (!atual.executando) agendar(atual, PRIMEIRA_PASSAGEM_MS);
  return true;
}

export function pararAgendador() {
  const atual = estado();
  atual.ativo = false;
  if (atual.timer) clearTimeout(atual.timer);
  atual.timer = null;
}
