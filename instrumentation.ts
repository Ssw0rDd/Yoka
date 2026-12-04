// Sobe o agendador de lembretes só no Node de produção e com YOKA_ROTINA_AGENDADOR=1.
// O build também chama register; ali o agendador não pode subir.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NODE_ENV !== "production") return;
  if (process.env.YOKA_ROTINA_AGENDADOR !== "1") return;
  if (process.env.NEXT_PHASE === "phase-production-build" || process.env.npm_lifecycle_event === "build") return;
  const { iniciarAgendador } = await import("./lib/rotina/agendador");
  iniciarAgendador();
}
