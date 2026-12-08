export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const emBuild = process.env.NEXT_PHASE === "phase-production-build" || process.env.npm_lifecycle_event === "build";
  if (!emBuild && process.env.ADMIN_SENHA) {
    const { aplicarSenhaAdmin } = await import("./lib/admin/senha-env");
    await aplicarSenhaAdmin();
  }
  if (process.env.NODE_ENV !== "production" || emBuild) return;
  if (process.env.YOKA_SIMULADO_AGENDADOR === "1") {
    const { iniciarAgendadorSimulado } = await import("./lib/simulado/agendador");
    iniciarAgendadorSimulado();
  }
  if (process.env.YOKA_ROTINA_AGENDADOR !== "1") return;
  const { iniciarAgendador } = await import("./lib/rotina/agendador");
  iniciarAgendador();
}
