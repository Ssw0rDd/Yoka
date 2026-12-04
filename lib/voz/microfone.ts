// Regras do botão de microfone e do painel de voz como funções puras, para testar sem montar a tela.
export type AcaoMicrofone = "parar" | "cancelar" | "comecar";

export function acaoDoMicrofone(gravando: boolean, transcrevendo: boolean): AcaoMicrofone {
  if (gravando) return "parar";
  if (transcrevendo) return "cancelar";
  return "comecar";
}

export function rotuloDoMicrofone(acao: AcaoMicrofone): string {
  if (acao === "parar") return "Parar e transcrever";
  if (acao === "cancelar") return "Parar a transcrição";
  return "Falar";
}

// Erros em que a voz para quieta, sem aviso de falha.
export function calarNaPausa(codigo: string): boolean {
  return codigo === "BLOQUEIO" || codigo === "CANCELADO";
}

export function classeDoMicrofone(gravando: boolean, movimento: "padrao" | "suave" | "sem"): string {
  return ["redondo", "microfone", gravando ? "gravando" : "", `movimento-${movimento}`].filter(Boolean).join(" ");
}

export function deveSoltarGravador(estado: string | undefined): boolean {
  return estado === "recording" || estado === "paused";
}

export function transcreverDepoisDeSoltar(calado: boolean): boolean {
  return !calado;
}

export function calarVozNasPreferencias(abertas: boolean): boolean {
  return abertas;
}

export function cortarTurnoAoCalar(origem: "pausa" | "preferencias"): boolean {
  return origem === "preferencias";
}

export function reabrirVozAoFecharPreferencias(estavaAberta: boolean, aberta: boolean): boolean {
  return estavaAberta && !aberta;
}

export function focarFecharDaVoz(aberturaNova: boolean): boolean {
  return aberturaNova;
}

export function fecharVozAoTrocarChat(aberta: boolean, chatQueSai: string | null, chatQueEntra: string | null): boolean {
  return aberta && chatQueSai !== chatQueEntra;
}

export function soltarMicrofoneAoTrocarChat(chatAtual: string | null, chatPedido: string | null): boolean {
  return chatPedido === null || chatAtual !== chatPedido;
}
